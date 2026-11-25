import { beforeEach, describe, expect, it, vi } from "vitest";
import { PATCH } from "../../app/api/orders/[id]/status/route";
import { POST as postQuote } from "../../app/api/orders/[id]/quote/route";
import { POST as postOrder } from "../../app/api/orders/route";
import { adminClient } from "../supabase/admin";
import { serverClient } from "../supabase/server";
import { sendWhatsApp } from "../whatsapp";
import type { OrderStatus } from "./state-machine";

vi.mock("../supabase/admin", () => ({ adminClient: vi.fn() }));
vi.mock("../supabase/server", () => ({ serverClient: vi.fn() }));
vi.mock("../whatsapp", () => ({
  buildTrackingUrl: (token: string, url: string) => new URL(`/track/${token}`, url).toString(),
  sendWhatsApp: vi.fn(),
}));

const token = "5a0d47a7f77d587070a4a6e9293549a7";
const ticket = "SRV-2611-042";
const phone = "6281234567890";
const customer = { name: "Budi", phone_wa: phone };
const params = { params: Promise.resolve({ id: "42" }) };
const url = "https://servis.example";

function mockDatabase(from: OrderStatus, to: OrderStatus, paid = false) {
  const data = {
    status: to, ticket_code: ticket, tracking_token: token, device_name: "Laptop",
    initial_complaint: "Mati total", accessories: null, diagnosis: "IC rusak", estimated_price: 350_000,
    pickup_deadline: "2026-11-30", payment_status: paid ? "PAID" : "UNPAID",
  };
  const save = vi.fn().mockResolvedValue({ data, error: null });
  const rpc = vi.fn((name: string) => name === "next_service_ticket_serial"
    ? Promise.resolve({ data: 42, error: null })
    : { single: save, maybeSingle: save });
  const payment = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), not: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: { amount: 345_000, method: "QRIS", paid_at: "2026-11-25T03:00:00Z" }, error: null }),
  };
  vi.mocked(adminClient).mockReturnValue({
    rpc,
    from: (table: string) => table === "payments" ? payment : {
      select: () => ({ eq: () => ({
        single: async () => ({ data: { customer }, error: null }),
        maybeSingle: async () => ({ data: { status: from, payment_status: data.payment_status }, error: null }),
      }) }),
    },
  } as unknown as ReturnType<typeof adminClient>);
  return { save, payment };
}

function mockStaff(role: "ADMIN" | "TECHNICIAN") {
  vi.mocked(serverClient).mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: { id: "staff-id" } }, error: null }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role } }) }) }) }),
  } as unknown as Awaited<ReturnType<typeof serverClient>>);
}

function request(path: string, method: "POST" | "PATCH", body: object) {
  return new Request(`${url}${path}`, { method, body: JSON.stringify(body) });
}

describe("pengiriman WhatsApp pada API order", () => {
  beforeEach(() => {
    vi.mocked(sendWhatsApp).mockReset().mockResolvedValue(true);
  });

  it("mengembalikan order tersimpan walaupun pengiriman bukti terima gagal", async () => {
    mockStaff("ADMIN");
    const { save } = mockDatabase("BELUM_DIKERJAKAN", "BELUM_DIKERJAKAN");
    vi.mocked(sendWhatsApp).mockResolvedValue(false);
    const response = await postOrder(request("/api/orders", "POST", {
      customerName: "Budi", phoneWa: "081234567890", deviceName: "Laptop", initialComplaint: "Mati total",
      photoUrls: [`${url}/foto.webp`],
    }));

    expect(response.status).toBe(201);
    expect(save).toHaveBeenCalledBefore(vi.mocked(sendWhatsApp));
    expect(sendWhatsApp).toHaveBeenCalledExactlyOnceWith(phone,
      expect.stringContaining(`${url}/track/${token}`), { event: "BELUM_DIKERJAKAN", ticketCode: ticket });
  });

  it("mengirim rincian harga setelah penawaran tersimpan", async () => {
    mockStaff("TECHNICIAN");
    const { save } = mockDatabase("PENGECEKAN", "PEMBAHASAN_HARGA");
    const response = await postQuote(request("/api/orders/42/quote", "POST", {
      diagnosis: "IC rusak", estimatedPrice: 350_000,
    }), params);

    expect(response.status).toBe(200);
    expect(save).toHaveBeenCalledBefore(vi.mocked(sendWhatsApp));
    expect(sendWhatsApp).toHaveBeenCalledExactlyOnceWith(phone,
      expect.stringContaining("Rp350.000"), { event: "PEMBAHASAN_HARGA", ticketCode: ticket });
  });

  it.each([
    ["DALAM_PENGERJAAN", "SELESAI", "TECHNICIAN", false, "sudah *SELESAI*"],
    ["BATAL", "PENGEMBALIAN", "TECHNICIAN", false, "sudah selesai dirakit ulang"],
    ["SELESAI", "SUDAH_DIAMBIL", "ADMIN", true, "- Total Dibayar: Rp345.000\n- Metode: QRIS"],
    ["PENGEMBALIAN", "SUDAH_DIAMBIL", "ADMIN", false, "sudah diserahkan"],
  ] as const)("mengirim pesan untuk %s → %s", async (from, to, role, paid, text) => {
    mockStaff(role);
    const { save, payment } = mockDatabase(from, to, paid);
    const response = await PATCH(request("/api/orders/42/status", "PATCH", { targetStatus: to }), params);

    expect(response.status).toBe(200);
    expect(save).toHaveBeenCalledBefore(vi.mocked(sendWhatsApp));
    expect(sendWhatsApp).toHaveBeenCalledExactlyOnceWith(phone,
      expect.stringContaining(text), { event: to, ticketCode: ticket });
    expect(payment.maybeSingle).toHaveBeenCalledTimes(paid ? 1 : 0);
  });

  it("melewatkan WhatsApp jika perubahan status kalah dalam pembaruan atomik", async () => {
    mockStaff("TECHNICIAN");
    const { save } = mockDatabase("DALAM_PENGERJAAN", "SELESAI");
    save.mockResolvedValueOnce({ data: null, error: null });
    const response = await PATCH(request("/api/orders/42/status", "PATCH", { targetStatus: "SELESAI" }), params);

    expect(response.status).toBe(409);
    expect(sendWhatsApp).not.toHaveBeenCalled();
  });
});
