import { randomBytes } from "node:crypto";

const jakartaTimeZone = "Asia/Jakarta";
const jakartaDateFormatter = new Intl.DateTimeFormat("en", {
  timeZone: jakartaTimeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const jakartaWeekdayFormatter = new Intl.DateTimeFormat("en", {
  timeZone: jakartaTimeZone,
  weekday: "short",
});

export function normalizePhoneWa(phone: string): string | null {
  const digits = phone.replace(/[\s-]/g, "").replace(/^\+/, "");
  let normalized = digits;
  if (digits.startsWith("08")) normalized = `62${digits.slice(1)}`;
  else if (digits.startsWith("8")) normalized = `62${digits}`;

  return /^628\d{7,12}$/.test(normalized) ? normalized : null;
}

export function formatJakartaDate(date: Date): string {
  const parts = Object.fromEntries(jakartaDateFormatter.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function ticketCodePrefix(date: Date): string {
  const [year, month] = formatJakartaDate(date).split("-");
  return `SRV-${year.slice(-2)}${month}`;
}

export function generateTicketCode(date: Date, serial: number): string {
  if (!Number.isSafeInteger(serial) || serial < 1) {
    throw new RangeError("Nomor urut tiket harus berupa bilangan bulat positif.");
  }

  return `${ticketCodePrefix(date)}-${String(serial).padStart(3, "0")}`;
}

export function generateTrackingToken(): string {
  return randomBytes(16).toString("hex");
}

export function addWorkingDaysSkipSunday(startDate: Date, workingDays: number): Date {
  if (!Number.isSafeInteger(workingDays) || workingDays < 0) {
    throw new RangeError("Jumlah hari kerja harus berupa bilangan bulat nonnegatif.");
  }

  const date = new Date(startDate);
  let added = 0;
  while (added < workingDays) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (jakartaWeekdayFormatter.format(date) !== "Sun") added++;
  }
  return date;
}
