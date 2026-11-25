import { describe, expect, it, vi } from "vitest";
import { PATCH } from "../../app/api/orders/[id]/status/route";
import { POST } from "../../app/api/track/[token]/confirm/route";
import { adminClient } from "../supabase/admin";
import { serverClient } from "../supabase/server";
import type { OrderStatus } from "./state-machine";

vi.mock("../supabase/admin", () => ({ adminClient: vi.fn() }));
vi.mock("../supabase/server", () => ({ serverClient: vi.fn() }));
vi.mock("../whatsapp", () => ({ buildTrackingUrl: vi.fn(), sendWhatsApp: vi.fn() }));

const id = "42";
const token = "5a0d47a7f77d587070a4a6e9293549a7";
const adminId = "0dfb0e1d-f782-48c3-ac56-8645c89f669e";

type AtomicUpdate = {
  p_order_id: string;
  p_expected_status: OrderStatus;
  p_target_status: OrderStatus;
  p_actor_type: "ADMIN" | "CUSTOMER";
};

describe("konfirmasi harga web dan manual", () => {
  it.each(["CUSTOMER", "ADMIN"] as const)("hanya mencatat %s yang memperbarui status terlebih dahulu", async (winner) => {
    let status: OrderStatus = "PEMBAHASAN_HARGA";
    let arrivals = 0;
    const bothReady = Promise.withResolvers<void>();
    const winnerFinished = Promise.withResolvers<void>();
    const logs: { status: OrderStatus; approval_source: string }[] = [];

    const rpc = vi.fn((_: string, update: AtomicUpdate) => ({
      maybeSingle: async () => {
        arrivals++;
        if (arrivals === 2) bothReady.resolve();
        await bothReady.promise;
        if (update.p_actor_type !== winner) await winnerFinished.promise;

        // Representasikan respons RPC yang hanya mengubah dan mencatat baris yang cocok.
        const matches = update.p_order_id === id && status === update.p_expected_status;
        let row = null;
        if (matches) {
          status = update.p_target_status;
          row = { status, approval_source: update.p_actor_type === "CUSTOMER" ? "WEB" : "MANUAL_WA" };
          logs.push(row);
        }
        if (update.p_actor_type === winner) winnerFinished.resolve();
        return { data: row, error: null };
      },
    }));
    const lookup = vi.fn((column: string, value: string) => ({
      maybeSingle: async () => ({
        data: column === "tracking_token" && value === token ? { id } : { status, payment_status: "UNPAID" },
        error: null,
      }),
    }));
    vi.mocked(adminClient).mockReturnValue({
      from: () => ({ select: () => ({ eq: lookup }) }), rpc,
    } as unknown as ReturnType<typeof adminClient>);
    vi.mocked(serverClient).mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: { id: adminId } }, error: null }) },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role: "ADMIN" } }) }) }) }),
    } as unknown as Awaited<ReturnType<typeof serverClient>>);

    const requests = {
      CUSTOMER: POST(new Request(`http://localhost/api/track/${token}/confirm`, {
        method: "POST", body: JSON.stringify({ decision: "APPROVE" }),
      }), { params: Promise.resolve({ token }) }),
      ADMIN: PATCH(new Request(`http://localhost/api/orders/${id}/status`, {
        method: "PATCH", body: JSON.stringify({ targetStatus: "BATAL", notes: "Customer membatalkan via WA" }),
      }), { params: Promise.resolve({ id }) }),
    };
    const loser = winner === "CUSTOMER" ? "ADMIN" : "CUSTOMER";
    const [success, conflict] = await Promise.all([requests[winner], requests[loser]]);
    const updated = winner === "CUSTOMER"
      ? { status: "DISETUJUI", approval_source: "WEB" }
      : { status: "BATAL", approval_source: "MANUAL_WA" };

    expect(success.status).toBe(200);
    expect(await success.json()).toEqual({ data: updated });
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toEqual({ error: {
      code: "CONFLICT", message: "Status servis sudah dikonfirmasi sebelumnya",
    } });
    expect(logs).toEqual([updated]);
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenCalledWith("transition_service_order", expect.objectContaining({
      p_order_id: id, p_expected_status: "PEMBAHASAN_HARGA", p_target_status: "DISETUJUI", p_actor_type: "CUSTOMER",
      p_actor_id: null,
    }));
    expect(rpc).toHaveBeenCalledWith("transition_service_order", expect.objectContaining({
      p_order_id: id, p_expected_status: "PEMBAHASAN_HARGA", p_target_status: "BATAL", p_actor_type: "ADMIN",
      p_actor_id: adminId, p_notes: "Customer membatalkan via WA",
    }));
    expect(lookup).toHaveBeenCalledWith("tracking_token", token);
  });
});
