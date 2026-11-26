import type { adminClient } from "../supabase/admin";
import { buildTrackingUrl, sendWhatsApp } from "../whatsapp";
import {
  orderReceivedMessage, pickupReceiptMessage, quoteMessage, returnReadyMessage, serviceCompletedMessage,
} from "../whatsapp/templates";
import type { OrderStatus, PaymentStatus } from "./state-machine";

type Database = ReturnType<typeof adminClient>;
type Customer = { name: string; phone_wa: string };
type Recipient = { customer: Customer } | { orderId: string };
type ReceiptPayment = { amount: number; method: "CASH" | "QRIS"; paidAt: string };

export type NotificationOrder = {
  status: OrderStatus;
  ticket_code: string;
  tracking_token: string;
  device_name: string;
  initial_complaint: string;
  accessories: string | null;
  diagnosis: string | null;
  estimated_price: number;
  pickup_deadline: string | null;
  payment_status: PaymentStatus;
};

async function findCustomer(db: Database, recipient: Recipient): Promise<Customer> {
  if ("customer" in recipient) return recipient.customer;

  const { data, error } = await db.from("service_orders")
    .select("customer:customers(name, phone_wa)")
    .eq("id", recipient.orderId)
    .single<{ customer: Customer | null }>();
  if (error) throw error;
  if (!data.customer) throw new Error("Data customer tidak ditemukan.");
  return data.customer;
}

async function findPayment(db: Database, orderId: string) {
  const { data, error } = await db.from("payments").select("amount, method, paid_at")
    .eq("order_id", orderId).eq("status", "PAID").not("paid_at", "is", null)
    .order("paid_at", { ascending: false }).order("id", { ascending: false }).limit(1)
    .maybeSingle<{ amount: number; method: "CASH" | "QRIS"; paid_at: string }>();
  if (error) throw error;
  return data ? { amount: data.amount, method: data.method, paidAt: data.paid_at } : undefined;
}

export async function notifyOrder(
  db: Database, requestUrl: string, order: NotificationOrder, recipient: Recipient, recordedPayment?: ReceiptPayment,
) {
  const { status, ticket_code: ticketCode } = order;
  const sendsOrderMessage = status === "BELUM_DIKERJAKAN" || status === "PEMBAHASAN_HARGA"
    || status === "SELESAI" || status === "PENGEMBALIAN";
  if (!recordedPayment && !sendsOrderMessage && status !== "SUDAH_DIAMBIL") return;

  const event = recordedPayment && status !== "SUDAH_DIAMBIL" ? "PAYMENT_PAID" : status;
  try {
    const customer = await findCustomer(db, recipient);
    const service = { customerName: customer.name, ticketCode, deviceName: order.device_name };
    let message: string;

    if (recordedPayment) {
      message = pickupReceiptMessage({ ...service, payment: recordedPayment, pickedUp: status === "SUDAH_DIAMBIL" });
    } else if (status === "SUDAH_DIAMBIL") {
      const payment = order.payment_status === "PAID" && "orderId" in recipient
        ? await findPayment(db, recipient.orderId)
        : undefined;
      message = pickupReceiptMessage({ ...service, payment });
    } else if (sendsOrderMessage) {
      const serviceWithLink = { ...service, trackingUrl: buildTrackingUrl(order.tracking_token, requestUrl) };
      switch (status) {
        case "BELUM_DIKERJAKAN":
          message = orderReceivedMessage({ ...serviceWithLink, initialComplaint: order.initial_complaint, accessories: order.accessories });
          break;
        case "PEMBAHASAN_HARGA":
          if (!order.diagnosis) throw new Error("Diagnosa order tidak ditemukan.");
          message = quoteMessage({ ...serviceWithLink, diagnosis: order.diagnosis, estimatedPrice: order.estimated_price });
          break;
        case "SELESAI":
        case "PENGEMBALIAN": {
          if (!order.pickup_deadline) throw new Error("Tenggat pengambilan tidak ditemukan.");
          const pickup = { ...serviceWithLink, pickupDeadline: order.pickup_deadline };
          message = status === "SELESAI"
            ? serviceCompletedMessage({ ...pickup, estimatedPrice: order.estimated_price })
            : returnReadyMessage(pickup);
          break;
        }
      }
    } else return;

    await sendWhatsApp(customer.phone_wa, message, { event, ticketCode });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Gagal membaca data notifikasi.";
    console.error("Gagal menyiapkan notifikasi WhatsApp", { event, ticketCode, detail });
  }
}
