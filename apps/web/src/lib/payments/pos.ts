import { ApiError, apiData, parseOrderId, readJsonObject, requireStaff } from "../orders/http";
import { notifyOrder, type NotificationOrder } from "../orders/notifications";
import { adminClient } from "../supabase/admin";

type RecordedPayment = {
  order: NotificationOrder;
  payment: { amount: number; method: "CASH" | "QRIS"; paid_at: string };
};

export function throwPaymentError(error: { code: string; message: string }): never {
  if (error.code === "PT404") throw new ApiError(404, "NOT_FOUND", error.message);
  if (error.code === "PT409") throw new ApiError(409, "CONFLICT", error.message);
  if (error.code === "PT400") throw new ApiError(400, "INVALID_INPUT", error.message);
  throw error;
}

export async function recordPayment(request: Request, orderId: string): Promise<Response> {
  const staff = await requireStaff(["ADMIN"]);
  const id = parseOrderId(orderId);
  const { method, amount, paymentId, markAsPickedUp = false } = await readJsonObject(request);
  if ((method !== "CASH" && method !== "QRIS") || typeof markAsPickedUp !== "boolean"
    || typeof amount !== "number" || !Number.isFinite(amount) || amount < 0
    || amount > 9_999_999_999.99 || Math.round(amount * 100) / 100 !== amount) {
    throw new ApiError(400, "INVALID_INPUT", "Metode, nominal, atau pilihan pengambilan tidak valid.");
  }

  const proofId = typeof paymentId === "string" || (typeof paymentId === "number" && Number.isSafeInteger(paymentId))
    ? String(paymentId) : "";
  if (method === "QRIS" && (!/^[1-9]\d{0,18}$/.test(proofId) || BigInt(proofId) > 9223372036854775807n)) {
    throw new ApiError(400, "INVALID_INPUT", "Pilih bukti pembayaran QRIS untuk diverifikasi.");
  }

  const db = adminClient();
  const { data, error } = await db.rpc("record_pos_payment", {
    p_order_id: id,
    p_method: method,
    p_amount: amount,
    p_payment_id: method === "QRIS" ? proofId : null,
    p_mark_as_picked_up: markAsPickedUp,
    p_actor_id: staff.id,
  });
  if (error) throwPaymentError(error);
  if (!data) throw new Error("Data pelunasan tidak tersedia.");

  const { order, payment } = data as RecordedPayment;
  await notifyOrder(db, request.url, order, { orderId: id }, {
    amount: payment.amount, method: payment.method, paidAt: payment.paid_at,
  });
  return apiData(data);
}
