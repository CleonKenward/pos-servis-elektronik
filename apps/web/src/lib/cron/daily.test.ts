import { afterEach, describe, expect, it, vi } from "vitest";
import { runDailyCron, type CronOrder, type DailyCronOperations } from "./daily";

const base = {
  ticket_code: "SRV-2611-001",
  device_name: "Laptop",
  tracking_token: "5a0d47a7f77d587070a4a6e9293549a7",
  estimated_price: 350000,
  customer: { name: "Budi", phone_wa: "6281234567890" },
  quote_sent_at: null,
  quote_reminder_sent: false,
  reminder_date: null,
  pickup_deadline: null,
  reminder_day4_sent: false,
};

afterEach(() => vi.restoreAllMocks());

function quote(id: string, sentAt: string | null, overrides?: Partial<CronOrder>): CronOrder {
  return { ...base, id, status: "PEMBAHASAN_HARGA", quote_sent_at: sentAt, ...overrides };
}

function pickup(
  id: string, status: "SELESAI" | "PENGEMBALIAN", overrides?: Partial<CronOrder>,
): CronOrder {
  return { ...base, id, status, reminder_date: "2026-11-23", pickup_deadline: "2026-11-24", ...overrides };
}

function createOperations(...orders: CronOrder[]) {
  const events: string[] = [];
  const active = new Map(orders.map((order) => [order.id, { ...order }]));
  const operations = {
    listOrders: vi.fn<DailyCronOperations["listOrders"]>(async (statuses) => (
      Array.from(active.values()).filter((row) => statuses.includes(row.status)).map((row) => ({ ...row }))
    )),
    transition: vi.fn<DailyCronOperations["transition"]>(async (order, target) => {
      events.push(`${order.id}:${target}`);
      return active.delete(order.id);
    }),
    setReminderSent: vi.fn<DailyCronOperations["setReminderSent"]>(async ({ order, kind }, sent) => {
      const row = active.get(order.id);
      const flag = kind === "quote" ? "quote_reminder_sent" : "reminder_day4_sent";
      if (!row || row[flag] === sent) return false;
      row[flag] = sent;
      return true;
    }),
    sendReminder: vi.fn<DailyCronOperations["sendReminder"]>(async ({ order, kind }) => {
      events.push(`${order.id}:${kind}`);
      return true;
    }),
  } satisfies DailyCronOperations;
  return { operations, events };
}

describe("cron harian", () => {
  const fridayQuote = "2026-11-20T16:30:00Z";
  const sundayWib = new Date("2026-11-22T16:59:00Z");
  const mondayWib = new Date("2026-11-22T17:00:00Z");
  const tuesdayWib = new Date("2026-11-23T17:00:00Z");
  const wednesdayWib = new Date("2026-11-24T17:00:00Z");

  it("mengirim pengingat H+2 dan membatalkan pada H+3 sesuai kalender WIB tanpa menghitung Minggu", async () => {
    const order = quote("1", fridayQuote);
    const { operations } = createOperations(order);

    expect(await runDailyCron(sundayWib, operations)).toMatchObject({ quotesCancelled: 0, quoteRemindersSent: 0 });
    expect(await runDailyCron(mondayWib, operations)).toMatchObject({ quotesCancelled: 0, quoteRemindersSent: 1 });
    expect(operations.sendReminder).toHaveBeenCalledWith(
      { order, kind: "quote", deadline: "2026-11-24" }, "2026-11-23",
    );
    expect(await runDailyCron(tuesdayWib, operations)).toMatchObject({ quotesCancelled: 1, quoteRemindersSent: 0 });
    expect(operations.transition).toHaveBeenCalledWith(expect.objectContaining({ id: "1" }), "BATAL");
    expect(operations.sendReminder).toHaveBeenCalledTimes(1);
  });

  it("menyelesaikan masing-masing cek transisi sebelum mengirim pengingat", async () => {
    const { operations, events } = createOperations(
      quote("1", fridayQuote),
      quote("2", "2026-11-19T09:00:00+07:00"),
      pickup("3", "SELESAI"),
      pickup("4", "PENGEMBALIAN", { reminder_date: "2026-11-20", pickup_deadline: "2026-11-21" }),
    );
    await expect(runDailyCron(mondayWib, operations)).resolves.toEqual({
      quotesCancelled: 1, quoteRemindersSent: 1, pickupsExpired: 1, pickupRemindersSent: 1, reminderFailures: 0,
    });
    expect(events).toEqual(["2:BATAL", "1:quote", "4:KEDALUWARSA", "3:pickup"]);
  });

  it("menggunakan Senin sebagai tenggat saat pengingat harga dikirim Sabtu", async () => {
    const { operations } = createOperations(quote("1", "2026-11-19T09:00:00+07:00"));
    const saturdayWib = new Date("2026-11-21T09:00:00+07:00");

    expect(await runDailyCron(saturdayWib, operations)).toMatchObject({ quotesCancelled: 0, quoteRemindersSent: 1 });
    expect(operations.sendReminder).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "quote", deadline: "2026-11-23" }), "2026-11-21",
    );
    expect(await runDailyCron(sundayWib, operations)).toMatchObject({ quotesCancelled: 0, quoteRemindersSent: 0 });
    expect(await runDailyCron(mondayWib, operations)).toMatchObject({ quotesCancelled: 1, quoteRemindersSent: 0 });
  });

  it.each(["SELESAI", "PENGEMBALIAN"] as const)(
    "menerapkan H+4 pengingat, H+5 inklusif, dan kedaluwarsa setelah H+5 untuk %s",
    async (status) => {
      const early = createOperations(pickup("1", status));
      expect(await runDailyCron(sundayWib, early.operations)).toMatchObject({ pickupsExpired: 0, pickupRemindersSent: 0 });
      expect(await runDailyCron(mondayWib, early.operations)).toMatchObject({ pickupsExpired: 0, pickupRemindersSent: 1 });

      const catchUp = createOperations(pickup("2", status));
      expect(await runDailyCron(tuesdayWib, catchUp.operations)).toMatchObject({ pickupsExpired: 0, pickupRemindersSent: 1 });
      expect(catchUp.operations.sendReminder).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "pickup", deadline: "2026-11-24" }), "2026-11-24",
      );

      const expired = createOperations(pickup("3", status));
      expect(await runDailyCron(wednesdayWib, expired.operations)).toMatchObject({ pickupsExpired: 1, pickupRemindersSent: 0 });
      expect(expired.events).toEqual(["3:KEDALUWARSA"]);
    },
  );

  it("mengabaikan pengingat yang sudah terkirim dan order dengan tanggal yang belum ditetapkan", async () => {
    const { operations } = createOperations(
      quote("1", fridayQuote, { quote_reminder_sent: true }),
      quote("2", null),
      pickup("3", "SELESAI", { reminder_day4_sent: true }),
      pickup("4", "PENGEMBALIAN", { pickup_deadline: null }),
      pickup("5", "SELESAI", { reminder_date: null }),
    );
    await expect(runDailyCron(mondayWib, operations)).resolves.toEqual({
      quotesCancelled: 0, quoteRemindersSent: 0, pickupsExpired: 0, pickupRemindersSent: 0, reminderFailures: 0,
    });
    expect(operations.setReminderSent).not.toHaveBeenCalled();
  });

  it("melanjutkan proses saat ada konflik transisi dan menahan pengingat yang sudah melewati tenggat", async () => {
    const { operations } = createOperations(
      quote("1", fridayQuote),
      pickup("2", "PENGEMBALIAN", { reminder_date: "2026-11-20", pickup_deadline: "2026-11-21" }),
    );
    operations.transition.mockResolvedValue(false);
    expect(await runDailyCron(tuesdayWib, operations)).toEqual({
      quotesCancelled: 0, quoteRemindersSent: 0, pickupsExpired: 0, pickupRemindersSent: 0, reminderFailures: 0,
    });
    expect(operations.transition).toHaveBeenCalledTimes(2);
    expect(operations.sendReminder).not.toHaveBeenCalled();
  });

  it.each(["ditolak", "error"] as const)("melepas klaim WhatsApp yang %s dan mencoba lagi pada cron berikutnya", async (failure) => {
    const { operations } = createOperations(
      quote("1", fridayQuote),
      pickup("2", "PENGEMBALIAN", { reminder_date: "2026-11-20", pickup_deadline: "2026-11-21" }),
      pickup("3", "SELESAI"),
    );
    if (failure === "ditolak") {
      operations.sendReminder.mockResolvedValueOnce(false);
    } else {
      vi.spyOn(console, "error").mockImplementation(() => {});
      operations.sendReminder.mockRejectedValueOnce(new Error("WhatsApp tidak siap"));
    }
    expect(await runDailyCron(mondayWib, operations)).toEqual({
      quotesCancelled: 0, quoteRemindersSent: 0, pickupsExpired: 1, pickupRemindersSent: 1, reminderFailures: 1,
    });
    expect(operations.setReminderSent).toHaveBeenCalledWith(
      expect.objectContaining({ order: expect.objectContaining({ id: "1" }) }), false,
    );
    expect(await runDailyCron(mondayWib, operations)).toMatchObject({
      quoteRemindersSent: 1, pickupRemindersSent: 0, reminderFailures: 0,
    });
  });

  it("mengirim satu pengingat per order pada eksekusi paralel dan berulang", async () => {
    const { operations } = createOperations(quote("1", fridayQuote), pickup("2", "SELESAI"));
    const summaries = await Promise.all([runDailyCron(mondayWib, operations), runDailyCron(mondayWib, operations)]);
    expect(summaries[0].quoteRemindersSent + summaries[1].quoteRemindersSent).toBe(1);
    expect(summaries[0].pickupRemindersSent + summaries[1].pickupRemindersSent).toBe(1);
    expect(operations.sendReminder).toHaveBeenCalledTimes(2);
    expect(await runDailyCron(mondayWib, operations)).toMatchObject({ quoteRemindersSent: 0, pickupRemindersSent: 0 });
  });
});
