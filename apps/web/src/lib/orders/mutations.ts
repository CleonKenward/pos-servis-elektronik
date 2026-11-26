import {
  addWorkingDaysSkipSunday, formatJakartaDate, normalizePhoneWa,
} from "./helpers";
import { ApiError, apiData, parseOrderId, parseTrackingToken, readJsonObject, requireStaff } from "./http";
import { notifyOrder, type NotificationOrder } from "./notifications";
import { allocateOrderTicket, assertPhotoPaths, readPhotoTicket } from "./photo-ticket";
import { isOrderStatus, validateTransition, type ActorType, type OrderStatus, type PaymentStatus } from "./state-machine";
import { adminClient } from "../supabase/admin";

type Database = ReturnType<typeof adminClient>;
type Actor = { type: ActorType; id: string | null };
type TransitionedOrder = NotificationOrder & {
  approval_source: "WEB" | "MANUAL_WA" | "AUTO_TIMEOUT" | null;
};

function readText(value: unknown, label: string, max = Infinity): string {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed || trimmed.length > max || trimmed.includes("\0")) {
    throw new ApiError(400, "INVALID_INPUT", `${label} tidak valid.`);
  }
  return trimmed;
}

function readOptionalText(value: unknown, label: string): string | null {
  if (value == null || (typeof value === "string" && !value.trim())) return null;
  return readText(value, label);
}

function isPhotoUrl(value: unknown): value is string {
  if (typeof value !== "string" || !/^https?:\/\//i.test(value) || value.trim() !== value || value.includes("\0")) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch {
    return false;
  }
}

export async function createOrder(request: Request): Promise<Response> {
  const staff = await requireStaff(["ADMIN"]);
  const body = await readJsonObject(request);
  const customerName = readText(body.customerName, "Nama customer", 100);
  const phoneWa = typeof body.phoneWa === "string" ? normalizePhoneWa(body.phoneWa) : null;
  if (!phoneWa) throw new ApiError(400, "INVALID_INPUT", "Nomor WhatsApp tidak valid.");

  const deviceName = readText(body.deviceName, "Nama unit", 150);
  const initialComplaint = readText(body.initialComplaint, "Keluhan awal");
  const accessories = readOptionalText(body.accessories, "Kelengkapan");
  const { photoUrls } = body;
  if (!Array.isArray(photoUrls) || photoUrls.length < 1 || photoUrls.length > 3 || !photoUrls.every(isPhotoUrl)) {
    throw new ApiError(400, "INVALID_INPUT", "Sertakan 1 sampai 3 URL foto kondisi awal yang valid.");
  }

  const db = adminClient();
  const reserved = body.uploadTicket === undefined ? null : readPhotoTicket(body.uploadTicket, staff.id);
  const { ticketCode, trackingToken } = reserved ?? await allocateOrderTicket(db);
  if (reserved) assertPhotoPaths(photoUrls, ticketCode);
  const trackingUrl = new URL(`/track/${trackingToken}`, request.url).toString();
  const { data, error } = await db.rpc("create_service_order", {
    p_ticket_code: ticketCode,
    p_tracking_token: trackingToken,
    p_customer_name: customerName,
    p_phone_wa: phoneWa,
    p_device_name: deviceName,
    p_initial_complaint: initialComplaint,
    p_accessories: accessories,
    p_photo_urls: photoUrls,
    p_actor_id: staff.id,
  }).single();
  if (reserved && error?.code === "23505") {
    const { data: saved, error: lookupError } = await db.from("service_orders").select("*")
      .eq("ticket_code", ticketCode).eq("tracking_token", trackingToken).maybeSingle();
    if (lookupError) throw lookupError;
    if (saved) return apiData({ ...saved, trackingUrl }, 201);
  }
  if (error) throw error;
  await notifyOrder(db, request.url, data as NotificationOrder, { customer: { name: customerName, phone_wa: phoneWa } });
  return apiData({ ...(data as Record<string, unknown>), trackingUrl }, 201);
}

async function orderForTransition(db: Database, id: string) {
  const { data, error } = await db.from("service_orders").select("status,payment_status").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiError(404, "NOT_FOUND", "Order servis tidak ditemukan.");
  return data as { status: OrderStatus; payment_status: PaymentStatus };
}

type TransitionCommand = {
  id: string;
  from: OrderStatus;
  to: OrderStatus;
  actor: Actor;
  paymentStatus?: PaymentStatus;
  notes?: string | null;
  quote?: { diagnosis: string; estimatedPrice: number };
};

export async function transitionOrder(db: Database, command: TransitionCommand) {
  const { id, from, to, actor, paymentStatus, notes, quote } = command;
  const validation = validateTransition(from, to, actor.type, paymentStatus);
  if (!validation.valid) {
    switch (validation.reason) {
      case "FORBIDDEN":
        throw new ApiError(403, "FORBIDDEN", "Anda tidak memiliki akses untuk tindakan ini.");
      case "PAYMENT_REQUIRED":
        throw new ApiError(409, "PAYMENT_REQUIRED", "Pembayaran harus lunas sebelum barang diambil.");
      case "INVALID_TRANSITION":
        throw new ApiError(409, "INVALID_TRANSITION", "Perubahan status tidak berlaku untuk status servis saat ini.");
    }
  }

  const now = new Date();
  const readyForPickup = to === "SELESAI" || to === "PENGEMBALIAN";
  const { data, error } = await db.rpc("transition_service_order", {
    p_order_id: id,
    p_expected_status: from,
    p_target_status: to,
    p_actor_type: actor.type,
    p_actor_id: actor.id,
    p_notes: notes ?? null,
    p_diagnosis: quote?.diagnosis ?? null,
    p_estimated_price: quote?.estimatedPrice ?? null,
    p_reminder_date: readyForPickup ? formatJakartaDate(addWorkingDaysSkipSunday(now, 4)) : null,
    p_pickup_deadline: readyForPickup ? formatJakartaDate(addWorkingDaysSkipSunday(now, 5)) : null,
    p_changed_at: now.toISOString(),
  }).maybeSingle();
  if (error) throw error;
  if (!data) {
    const message = to === "DISETUJUI" || to === "BATAL"
      ? "Status servis sudah dikonfirmasi sebelumnya"
      : "Status servis sudah berubah. Muat ulang tiket dan coba lagi.";
    throw new ApiError(409, "CONFLICT", message);
  }
  return data as TransitionedOrder;
}

export async function submitQuote(request: Request, orderId: string): Promise<Response> {
  const staff = await requireStaff();
  const id = parseOrderId(orderId);
  const body = await readJsonObject(request);
  const diagnosis = readText(body.diagnosis, "Diagnosa");
  const { estimatedPrice } = body;
  if (typeof estimatedPrice !== "number" || !Number.isFinite(estimatedPrice)
      || estimatedPrice < 0 || estimatedPrice > 9_999_999_999.99
      || Math.round(estimatedPrice * 100) / 100 !== estimatedPrice) {
    throw new ApiError(400, "INVALID_INPUT", "Estimasi biaya tidak valid. Gunakan maksimal dua angka desimal.");
  }

  const db = adminClient();
  const order = await orderForTransition(db, id);
  const updated = await transitionOrder(db, {
    id, from: order.status, to: "PEMBAHASAN_HARGA", actor: { type: staff.role, id: staff.id },
    quote: { diagnosis, estimatedPrice },
  });
  await notifyOrder(db, request.url, updated, { orderId: id });
  return apiData(updated);
}

export async function changeStatus(request: Request, orderId: string): Promise<Response> {
  const staff = await requireStaff();
  const id = parseOrderId(orderId);
  const body = await readJsonObject(request);
  const to = body.targetStatus;
  if (!isOrderStatus(to)) throw new ApiError(400, "INVALID_INPUT", "Status tujuan tidak valid.");
  if (to === "PEMBAHASAN_HARGA") {
    throw new ApiError(400, "INVALID_INPUT", "Kirim diagnosa dan estimasi biaya melalui endpoint penawaran.");
  }
  const notes = readOptionalText(body.notes, "Catatan");
  const db = adminClient();
  const order = await orderForTransition(db, id);
  const updated = await transitionOrder(db, {
    id, from: to === "DISETUJUI" || to === "BATAL" ? "PEMBAHASAN_HARGA" : order.status, to,
    actor: { type: staff.role, id: staff.id }, paymentStatus: order.payment_status, notes,
  });
  await notifyOrder(db, request.url, updated, { orderId: id });
  return apiData(updated);
}

export async function confirmTrackedOrder(request: Request, tokenParam: string): Promise<Response> {
  const token = parseTrackingToken(tokenParam);
  const { decision } = await readJsonObject(request);
  if (decision !== "APPROVE" && decision !== "CANCEL") {
    throw new ApiError(400, "INVALID_INPUT", "Pilih Setuju Servis atau Batalkan.");
  }

  const db = adminClient();
  const { data: order, error } = await db.from("service_orders").select("id::text").eq("tracking_token", token).maybeSingle();
  if (error) throw error;
  if (!order) throw new ApiError(404, "NOT_FOUND", "Tiket servis tidak ditemukan.");

  const updated = await transitionOrder(db, {
    id: order.id, from: "PEMBAHASAN_HARGA", to: decision === "APPROVE" ? "DISETUJUI" : "BATAL",
    actor: { type: "CUSTOMER", id: null },
  });
  return apiData({ status: updated.status, approval_source: updated.approval_source });
}
