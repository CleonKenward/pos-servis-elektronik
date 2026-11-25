import { afterEach, describe, expect, it, vi } from "vitest";
import { sendWhatsApp } from "./index";

vi.mock("server-only", () => ({}));

const context = { event: "BELUM_DIKERJAKAN", ticketCode: "SRV-2611-001" };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("pengiriman WhatsApp", () => {
  it.each([undefined, "mock"])("mencatat pesan tanpa memanggil bot dengan WA_PROVIDER=%s", async (provider) => {
    vi.stubEnv("WA_PROVIDER", provider);
    const fetchBot = vi.fn();
    vi.stubGlobal("fetch", fetchBot);
    const log = vi.spyOn(console, "info").mockImplementation(() => {});

    expect(await sendWhatsApp("081234567890", "Bukti terima", context)).toBe(true);
    expect(log).toHaveBeenCalledWith("[WhatsApp mock]", { phone: "6281234567890", message: "Bukti terima" });
    expect(fetchBot).not.toHaveBeenCalled();
  });

  it("mengirim nomor yang dinormalisasi ke bot dengan header autentikasi", async () => {
    vi.stubEnv("WA_PROVIDER", "baileys");
    vi.stubEnv("WA_BOT_URL", "http://localhost:3001/");
    vi.stubEnv("WA_BOT_API_KEY", "bot-test-key");
    const fetchBot = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchBot);

    expect(await sendWhatsApp("+62 812-3456-7890", "Bukti terima", context)).toBe(true);
    expect(fetchBot).toHaveBeenCalledWith("http://localhost:3001/send", expect.objectContaining({
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": "bot-test-key" },
      body: JSON.stringify({ phone: "6281234567890", message: "Bukti terima" }),
    }));
  });

  it("mencatat penolakan bot dan mengembalikan false tanpa melempar error", async () => {
    vi.stubEnv("WA_PROVIDER", "baileys");
    vi.stubEnv("WA_BOT_URL", "http://localhost:3001");
    vi.stubEnv("WA_BOT_API_KEY", "bot-test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await sendWhatsApp("6281234567890", "Bukti terima", context)).toBe(false);
    expect(log).toHaveBeenCalledWith("Pengiriman WhatsApp gagal.", context, expect.any(Error));
  });
});
