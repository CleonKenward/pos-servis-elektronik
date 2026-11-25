import { addWorkingDaysSkipSunday, formatJakartaDate } from "../orders/helpers";

export type CronOrderStatus = "PEMBAHASAN_HARGA" | "SELESAI" | "PENGEMBALIAN";
export type CronOrder = {
  id: string;
  status: CronOrderStatus;
  ticket_code: string;
  device_name: string;
  tracking_token: string;
  estimated_price: number;
  customer: { name: string; phone_wa: string };
  quote_sent_at: string | null;
  quote_reminder_sent: boolean;
  reminder_date: string | null;
  pickup_deadline: string | null;
  reminder_day4_sent: boolean;
};

export type PendingReminder = {
  order: CronOrder;
  kind: "quote" | "pickup";
  deadline: string;
};

export type DailyCronOperations = {
  listOrders(statuses: CronOrderStatus[]): Promise<CronOrder[]>;
  transition(order: CronOrder, target: "BATAL" | "KEDALUWARSA"): Promise<boolean>;
  setReminderSent(reminder: PendingReminder, sent: boolean): Promise<boolean>;
  sendReminder(reminder: PendingReminder, todayWib: string): Promise<boolean>;
};

async function sendReminders(reminders: PendingReminder[], todayWib: string, operations: DailyCronOperations) {
  let sent = 0;
  let failed = 0;
  for (const reminder of reminders) {
    // Claim the flag with compare-and-set so concurrent cron runs cannot both send.
    if (!await operations.setReminderSent(reminder, true)) continue;
    let accepted = false;
    try {
      accepted = await operations.sendReminder(reminder, todayWib);
    } catch {
      console.error("Gagal memproses pengingat WhatsApp", {
        ticketCode: reminder.order.ticket_code,
        kind: reminder.kind,
      });
    } finally {
      if (!accepted) await operations.setReminderSent(reminder, false);
    }
    if (accepted) sent++;
    else failed++;
  }
  return { sent, failed };
}

export async function runDailyCron(now: Date, operations: DailyCronOperations) {
  const todayWib = formatJakartaDate(now);
  let quotesCancelled = 0;
  let pickupsExpired = 0;
  const quoteReminders: PendingReminder[] = [];
  const pickupReminders: PendingReminder[] = [];

  for (const order of await operations.listOrders(["PEMBAHASAN_HARGA"])) {
    if (!order.quote_sent_at) continue;
    const quoteSentAt = new Date(order.quote_sent_at);
    const deadline = formatJakartaDate(addWorkingDaysSkipSunday(quoteSentAt, 3));
    if (todayWib >= deadline) {
      if (await operations.transition(order, "BATAL")) quotesCancelled++;
      continue;
    }
    if (!order.quote_reminder_sent && todayWib >= formatJakartaDate(addWorkingDaysSkipSunday(quoteSentAt, 2))) {
      quoteReminders.push({ order, kind: "quote", deadline });
    }
  }
  const quotes = await sendReminders(quoteReminders, todayWib, operations);

  for (const order of await operations.listOrders(["SELESAI", "PENGEMBALIAN"])) {
    if (!order.pickup_deadline) continue;
    if (todayWib > order.pickup_deadline) {
      if (await operations.transition(order, "KEDALUWARSA")) pickupsExpired++;
      continue;
    }
    if (!order.reminder_day4_sent && order.reminder_date && todayWib >= order.reminder_date) {
      pickupReminders.push({ order, kind: "pickup", deadline: order.pickup_deadline });
    }
  }
  const pickups = await sendReminders(pickupReminders, todayWib, operations);

  return {
    quotesCancelled,
    quoteRemindersSent: quotes.sent,
    pickupsExpired,
    pickupRemindersSent: pickups.sent,
    reminderFailures: quotes.failed + pickups.failed,
  };
}
