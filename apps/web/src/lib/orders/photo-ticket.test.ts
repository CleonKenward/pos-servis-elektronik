import { afterEach, describe, expect, it, vi } from "vitest";
import { assertPhotoPaths, readPhotoTicket, signPhotoTicket } from "./photo-ticket";

const ticket = { ticketCode: "SRV-2611-004", trackingToken: "a".repeat(32) };

afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

describe("reservasi kode tiket untuk unggah foto", () => {
  it("mengikat kode tiket dan tracking token ke Admin yang meminta", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-key");
    const signed = signPhotoTicket(ticket, "admin-1");
    expect(readPhotoTicket(signed.uploadTicket, "admin-1")).toEqual(ticket);
    expect(() => readPhotoTicket(signed.uploadTicket, "admin-2")).toThrow("tidak berlaku");
    const modified = (signed.uploadTicket.startsWith("a") ? "b" : "a") + signed.uploadTicket.slice(1);
    expect(() => readPhotoTicket(modified, "admin-1")).toThrow("tidak berlaku");
  });

  it("menolak reservasi setelah kedaluwarsa", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-key");
    vi.useFakeTimers();
    const signed = signPhotoTicket(ticket, "admin-1");
    vi.setSystemTime(signed.expiresAt);
    expect(() => readPhotoTicket(signed.uploadTicket, "admin-1")).toThrow("tidak berlaku");
  });

  it("menerima format WebP dan JPEG pada bucket dan kode yang sesuai", () => {
    const origin = "https://storage.example";
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", origin);
    const prefix = `${origin}/storage/v1/object/public/order-photos/orders/${ticket.ticketCode}`;
    expect(() => assertPhotoPaths([`${prefix}/1795651200000_0.webp`, `${prefix}/1795651200000_1.jpg`], ticket.ticketCode)).not.toThrow();
    expect(() => assertPhotoPaths([`${prefix}/1795651200000_0.jpg`], "SRV-2611-005")).toThrow("folder unggah");
    expect(() => assertPhotoPaths([`${prefix}/subfolder/1795651200000_0.webp`], ticket.ticketCode)).toThrow("folder unggah");
    expect(() => assertPhotoPaths([`${prefix}/1795651200000_0.webp?x=1`], ticket.ticketCode)).toThrow("folder unggah");
  });
});
