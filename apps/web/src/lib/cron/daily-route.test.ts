import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../app/api/cron/daily/route";
import { adminClient } from "../supabase/admin";

vi.mock("../supabase/admin", () => ({ adminClient: vi.fn() }));
vi.mock("../supabase/server", () => ({ serverClient: vi.fn() }));
vi.mock("../whatsapp", () => ({}));

const secret = "cron-secret";

function request(authorization?: string) {
  return new Request("https://servis.example/api/cron/daily", {
    method: "POST",
    headers: authorization ? { Authorization: authorization } : undefined,
  });
}

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("POST /api/cron/daily", () => {
  it.each([undefined, "Bearer cron-secreu", "Basic cron-secret"])(
    "menolak header Authorization %s sebelum mengakses database",
    async (authorization) => {
      vi.stubEnv("CRON_SECRET", secret);
      const response = await POST(request(authorization));
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ error: { code: "UNAUTHORIZED" } });
      expect(adminClient).not.toHaveBeenCalled();
    },
  );

  it("menolak proses jika secret cron belum diatur", async () => {
    vi.stubEnv("CRON_SECRET", undefined);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await POST(request(`Bearer ${secret}`));
    expect(response.status).toBe(500);
    expect(adminClient).not.toHaveBeenCalled();
  });

  it("menjalankan transisi atomik sebagai SYSTEM dan menghitung hanya perubahan yang berhasil", async () => {
    vi.stubEnv("CRON_SECRET", secret);
    vi.setSystemTime(new Date("2026-11-25T09:00:00+07:00"));
    const orders = [
      { id: "41", status: "PEMBAHASAN_HARGA", quote_sent_at: "2026-11-20T09:00:00+07:00" },
      { id: "42", status: "PEMBAHASAN_HARGA", quote_sent_at: "2026-11-20T09:00:00+07:00" },
      { id: "43", status: "PENGEMBALIAN", pickup_deadline: "2026-11-24" },
    ];
    const rpc = vi.fn((_name: string, update: { p_order_id: string; p_target_status: string }) => ({
      maybeSingle: async () => ({
        data: update.p_order_id === "42" ? null : { status: update.p_target_status }, error: null,
      }),
    }));
    vi.mocked(adminClient).mockReturnValue({
      from: () => ({
        select: () => ({
          in: (_column: string, statuses: string[]) => ({
            order: () => ({
              limit: () => ({
                overrideTypes: async () => ({ data: orders.filter((order) => statuses.includes(order.status)), error: null }),
              }),
            }),
          }),
        }),
      }),
      rpc,
    } as unknown as ReturnType<typeof adminClient>);

    const response = await POST(request(`Bearer ${secret}`));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual({
      data: { quotesCancelled: 1, quoteRemindersSent: 0, pickupsExpired: 1, pickupRemindersSent: 0, reminderFailures: 0 },
    });
    for (const id of ["41", "42"]) {
      expect(rpc).toHaveBeenCalledWith("transition_service_order", expect.objectContaining({
        p_order_id: id, p_expected_status: "PEMBAHASAN_HARGA", p_target_status: "BATAL",
        p_actor_type: "SYSTEM", p_actor_id: null,
      }));
    }
    expect(rpc).toHaveBeenLastCalledWith("transition_service_order", expect.objectContaining({
      p_order_id: "43", p_expected_status: "PENGEMBALIAN", p_target_status: "KEDALUWARSA",
      p_actor_type: "SYSTEM", p_actor_id: null,
    }));
  });
});
