import { ApiError } from "../orders/http";
import { transitionOrder } from "../orders/mutations";
import { adminClient } from "../supabase/admin";
import { buildTrackingUrl, sendWhatsApp } from "../whatsapp";
import { pickupReminderMessage, quoteReminderMessage } from "../whatsapp/templates";
import type { CronOrder, CronOrderStatus, DailyCronOperations, PendingReminder } from "./daily";

type Database = ReturnType<typeof adminClient>;

async function listOrders(db: Database, statuses: CronOrderStatus[]) {
  const pageSize = 500;
  const orders: CronOrder[] = [];
  let afterId: string | undefined;

  while (true) {
    const query = db.from("service_orders").select(`
      id::text, status, ticket_code, device_name, tracking_token, estimated_price,
      quote_sent_at, quote_reminder_sent, reminder_date, pickup_deadline,
      reminder_day4_sent, customer:customers(name, phone_wa)
    `).in("status", statuses).order("id").limit(pageSize);
    if (afterId) query.gt("id", afterId);

    const { data, error } = await query.overrideTypes<CronOrder[], { merge: false }>();
    if (error) throw error;
    orders.push(...data);
    if (data.length < pageSize) return orders;
    afterId = data.at(-1)?.id;
  }
}

async function setReminderSent(db: Database, { order, kind }: PendingReminder, sent: boolean) {
  const flag = kind === "quote" ? "quote_reminder_sent" : "reminder_day4_sent";
  const query = db.from("service_orders").update({ [flag]: sent }).eq("id", order.id).eq(flag, !sent);
  if (sent) query.eq("status", order.status);
  if (kind === "quote" && order.quote_sent_at) query.eq("quote_sent_at", order.quote_sent_at);
  else if (kind === "pickup" && order.reminder_date && order.pickup_deadline) {
    query.eq("reminder_date", order.reminder_date).eq("pickup_deadline", order.pickup_deadline);
  } else return false;

  const { data, error } = await query.select("id::text").maybeSingle();
  if (error) throw error;
  return data !== null;
}

function sendReminder({ order, kind, deadline }: PendingReminder, todayWib: string, requestUrl: string) {
  const event = kind === "quote" ? "QUOTE_REMINDER" : "PICKUP_REMINDER";
  const details = {
    customerName: order.customer.name,
    deviceName: order.device_name,
    ticketCode: order.ticket_code,
    trackingUrl: buildTrackingUrl(order.tracking_token, requestUrl),
    todayWib,
  };
  const message = kind === "quote"
    ? quoteReminderMessage({ ...details, estimatedPrice: order.estimated_price, confirmationDeadline: deadline })
    : pickupReminderMessage({ ...details, pickupDeadline: deadline });
  return sendWhatsApp(order.customer.phone_wa, message, { event, ticketCode: order.ticket_code });
}

export function dailyCronOperations(requestUrl: string): DailyCronOperations {
  const db = adminClient();
  return {
    listOrders: (statuses) => listOrders(db, statuses),
    async transition(order, target) {
      try {
        await transitionOrder(db, {
          id: order.id,
          from: order.status,
          to: target,
          actor: { type: "SYSTEM", id: null },
          notes: target === "BATAL" ? "Batas konfirmasi harga telah tercapai." : "Batas waktu pengambilan telah lewat.",
        });
        return true;
      } catch (error) {
        if (error instanceof ApiError && error.code === "CONFLICT") return false;
        throw error;
      }
    },
    setReminderSent: (reminder, sent) => setReminderSent(db, reminder, sent),
    sendReminder: (reminder, todayWib) => sendReminder(reminder, todayWib, requestUrl),
  };
}
