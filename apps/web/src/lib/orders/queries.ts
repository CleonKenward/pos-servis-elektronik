import { adminClient } from "../supabase/admin";
import { proofBucket } from "../payments/proofs";
import { getPaymentProvider } from "../payments/provider";
import { apiData, apiRoute, ApiError, parseOrderId, parseTrackingToken, requireStaff } from "./http";
import { isOrderStatus } from "./state-machine";
import { technicianStatuses, type OrderDetail } from "./staff-ui";

function literalSearch(value: string) {
  // PostgreSQL treats everything after ***= literally. Quote the PostgREST value separately.
  return `"***=${value.replace(/[\\"]/g, "\\$&")}"`;
}

export async function listOrders(request: Request): Promise<Response> {
  await requireStaff();
  const params = new URL(request.url).searchParams;
  const status = params.get("status");
  const search = params.get("search")?.trim();

  if (status !== null && !isOrderStatus(status)) {
    throw new ApiError(400, "INVALID_STATUS", "Filter status servis tidak valid.");
  }
  if (search && (search.length > 150 || search.includes("\0"))) {
    throw new ApiError(400, "INVALID_SEARCH", "Kata pencarian tidak valid atau melebihi 150 karakter.");
  }

  const query = adminClient()
    .from("service_orders")
    .select(`
      id, ticket_code, device_name, technician_id, estimated_price, status,
      payment_status, pickup_deadline, created_at, updated_at,
      customer:customers(name, phone_wa), order_photos(count), matching_customer:customers()
    `)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  if (status !== null) query.eq("status", status);
  else if (params.get("scope") === "work") query.in("status", technicianStatuses);
  if (search) {
    const term = literalSearch(search);
    const phone = /^\+?\d[\d\s-]*$/.test(search)
      ? search.replace(/[+\s-]/g, "").replace(/^0(?=8)/, "62")
      : search;

    query
      .or(`name.imatch.${term},phone_wa.imatch.${literalSearch(phone)}`, {
        referencedTable: "matching_customer",
      })
      .or(`ticket_code.imatch.${term},matching_customer.not.is.null`);
  }

  const { data, error } = await query;
  if (error) throw error;
  return apiData(data.map(({ order_photos, ...order }) => ({
    ...order,
    photo_count: order_photos?.[0]?.count ?? 0,
  })));
}

export async function getOrder(id: string): Promise<Response> {
  const staff = await requireStaff();
  const orderId = parseOrderId(id);
  const db = adminClient();
  const { data, error } = await db
    .from("service_orders")
    .select(`*, customer:customers(*), order_photos(*), status_logs(*),
      payments(id::text, order_id, amount, method, status, qris_reference_id, proof_image_url, verified_by, paid_at, created_at)`)
    .eq("id", orderId)
    .order("id", { referencedTable: "order_photos" })
    .order("created_at", { referencedTable: "status_logs" })
    .order("id", { referencedTable: "status_logs" })
    .order("created_at", { referencedTable: "payments", ascending: false })
    .order("id", { referencedTable: "payments", ascending: false })
    .maybeSingle<OrderDetail>();

  if (error) throw error;
  if (!data) throw new ApiError(404, "NOT_FOUND", "Order servis tidak ditemukan.");
  const proofPaths = staff.role === "ADMIN" && data.status === "SELESAI" && data.payment_status === "UNPAID"
    ? data.payments.flatMap(({ method, status, proof_image_url }) =>
      method === "QRIS" && status === "PENDING" && proof_image_url?.startsWith("orders/") ? [proof_image_url] : [])
    : [];
  const signedProofs = new Map<string, string>();
  if (proofPaths.length) {
    const { data: links, error: signingError } = await db.storage.from(proofBucket).createSignedUrls(proofPaths, 900);
    if (signingError) console.error("Gagal membuka bukti QRIS", signingError.message);
    for (const link of links ?? []) {
      if (link.path && link.signedUrl) signedProofs.set(link.path, link.signedUrl);
    }
  }
  return apiData({
    ...data,
    payments: data.payments.map((payment) => ({
      ...payment, proof_image_url: signedProofs.get(payment.proof_image_url ?? "") ?? null,
    })),
  });
}

export function getTrackingResponse(token: string): Promise<Response> {
  return apiRoute(() => getTrackedOrder(token));
}

async function getTrackedOrder(token: string): Promise<Response> {
  const trackingToken = parseTrackingToken(token);
  const { data, error } = await adminClient()
    .from("service_orders")
    .select(`
      ticket_code, device_name, initial_complaint, accessories, diagnosis, estimated_price,
      status, payment_status, pickup_deadline, photos:order_photos(photo_url, stage, created_at),
      timeline:status_logs(status, created_at), pending:payments(status)
    `)
    .eq("tracking_token", trackingToken)
    .eq("pending.method", "QRIS")
    .eq("pending.status", "PENDING")
    .limit(1, { referencedTable: "pending" })
    .order("id", { referencedTable: "photos" })
    .order("created_at", { referencedTable: "timeline" })
    .order("id", { referencedTable: "timeline" })
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new ApiError(404, "NOT_FOUND", "Tiket servis tidak ditemukan.");

  const { pending, ...order } = data;
  const qris = order.status === "SELESAI" && order.payment_status === "UNPAID"
    ? { ...getPaymentProvider().quote(order.estimated_price), proof_pending: pending.length > 0 }
    : null;
  return apiData({ ...order, qris });
}
