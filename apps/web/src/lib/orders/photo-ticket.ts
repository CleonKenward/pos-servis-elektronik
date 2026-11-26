import { createHmac, timingSafeEqual } from "node:crypto";
import type { adminClient } from "../supabase/admin";
import { generateTicketCode, generateTrackingToken, ticketCodePrefix } from "./helpers";
import { ApiError } from "./http";

const lifetime = 60 * 60 * 1000;
type Ticket = { ticketCode: string; trackingToken: string };

export async function allocateOrderTicket(db: ReturnType<typeof adminClient>): Promise<Ticket> {
  const now = new Date();
  const { data, error } = await db.rpc("next_service_ticket_serial", { p_ticket_prefix: ticketCodePrefix(now) });
  if (error) throw error;
  return { ticketCode: generateTicketCode(now, data), trackingToken: generateTrackingToken() };
}

function signature(payload: string) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Konfigurasi kunci Supabase server belum tersedia.");
  return createHmac("sha256", key).update(`order-photo-ticket:${payload}`).digest();
}

export function signPhotoTicket(ticket: Ticket, staffId: string) {
  const expiresAt = Date.now() + lifetime;
  const payload = Buffer.from(JSON.stringify({ ...ticket, staffId, expiresAt })).toString("base64url");
  return { ticketCode: ticket.ticketCode, expiresAt, uploadTicket: `${payload}.${signature(payload).toString("base64url")}` };
}

export function readPhotoTicket(value: unknown, staffId: string): Ticket {
  const invalid = new ApiError(400, "INVALID_PHOTO_TICKET", "Kode unggah foto sudah tidak berlaku. Coba simpan lagi.");
  if (typeof value !== "string" || value.length > 1024 || !/^[\w-]+\.[\w-]{43}$/.test(value)) throw invalid;
  const [payload, encodedSignature] = value.split(".");
  if (!timingSafeEqual(signature(payload), Buffer.from(encodedSignature, "base64url"))) throw invalid;
  const ticket = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  if (ticket.staffId !== staffId || ticket.expiresAt <= Date.now()) throw invalid;
  return { ticketCode: ticket.ticketCode, trackingToken: ticket.trackingToken };
}

export function assertPhotoPaths(urls: string[], ticketCode: string) {
  const base = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!);
  const prefix = `${base.pathname.replace(/\/$/, "")}/storage/v1/object/public/order-photos/orders/${ticketCode}/`;
  const valid = urls.every((value, index) => {
    const url = new URL(value);
    return url.origin === base.origin && !url.search && !url.hash && url.pathname.startsWith(prefix)
      && new RegExp(`^\\d{13}_${index}\\.(webp|jpg)$`).test(url.pathname.slice(prefix.length));
  });
  if (!valid) throw new ApiError(400, "INVALID_INPUT", "Foto harus berasal dari folder unggah tiket ini.");
}
