import { formatJakartaDate } from "../orders/helpers";

type Ticket = { customerName: string; ticketCode: string; deviceName: string };
type TrackedTicket = Ticket & { trackingUrl: string };
type PickupTicket = TrackedTicket & { pickupDeadline: string };

const amountFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
const deadlineFormatter = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "long" });
const paidAtFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  dateStyle: "long",
  timeStyle: "short",
});

function shopName(): string {
  return process.env.SHOP_NAME?.trim() || "toko kami";
}

function formatDeadline(deadline: string): string {
  return deadlineFormatter.format(new Date(`${deadline}T00:00:00+07:00`));
}

function nextCalendarDate(date: string): string {
  const tomorrow = new Date(`${date}T00:00:00+07:00`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  return formatJakartaDate(tomorrow);
}

export function orderReceivedMessage({
  customerName, ticketCode, deviceName, initialComplaint, accessories, trackingUrl,
}: TrackedTicket & { initialComplaint: string; accessories: string | null }): string {
  return `Halo Kak ${customerName}, terima kasih sudah mempercayakan servis di ${shopName()}!
Barang Anda sudah kami terima dengan detail:
- No. Tiket: ${ticketCode}
- Unit: ${deviceName}
- Keluhan: ${initialComplaint}
- Kelengkapan: ${accessories || "Tidak ada"}

Pantau progres servis & bukti foto kondisi awal secara langsung di link berikut:
${trackingUrl}`;
}

export function quoteMessage({
  customerName, ticketCode, deviceName, diagnosis, estimatedPrice, trackingUrl,
}: TrackedTicket & { diagnosis: string; estimatedPrice: number }): string {
  return `Halo Kak ${customerName}, hasil pengecekan untuk tiket ${ticketCode} (${deviceName}) sudah keluar:
- Diagnosa: ${diagnosis}
- Estimasi Biaya: Rp${amountFormatter.format(estimatedPrice)}

Silakan konfirmasi *Setuju* atau *Batal* langsung melalui link berikut (atau balas chat ini):
${trackingUrl}

Catatan: Jika tidak ada konfirmasi dalam 3 hari kerja, servis otomatis dibatalkan.`;
}

export function quoteReminderMessage({
  customerName, ticketCode, deviceName, estimatedPrice, trackingUrl, confirmationDeadline, todayWib,
}: TrackedTicket & { estimatedPrice: number; confirmationDeadline?: string; todayWib?: string }): string {
  const deadline = !confirmationDeadline || (todayWib && confirmationDeadline === nextCalendarDate(todayWib))
    ? "besok"
    : formatDeadline(confirmationDeadline);
  return `Halo Kak ${customerName}, sekadar mengingatkan untuk konfirmasi biaya servis tiket ${ticketCode} (${deviceName}) sebesar Rp${amountFormatter.format(estimatedPrice)}.

Jika belum ada konfirmasi hingga ${deadline} (hari ke-3), sistem akan otomatis membatalkan servis dan merakit ulang unit Anda.
Konfirmasi cepat di sini: ${trackingUrl}`;
}

export function serviceCompletedMessage({
  customerName, ticketCode, deviceName, estimatedPrice, pickupDeadline, trackingUrl,
}: PickupTicket & { estimatedPrice: number }): string {
  return `Kabar baik Kak ${customerName}! Servis tiket ${ticketCode} (${deviceName}) sudah *SELESAI* dan siap diambil.
- Total Biaya: Rp${amountFormatter.format(estimatedPrice)}
- Batas Pengambilan: ${formatDeadline(pickupDeadline)} (5 hari kerja, di luar hari Minggu)

Anda dapat melihat detail & melakukan pembayaran QRIS melalui link berikut, atau bayar tunai saat pengambilan:
${trackingUrl}

Disclaimer: Melewati batas waktu pengambilan 5 hari kerja, barang di luar tanggung jawab toko.`;
}

export function returnReadyMessage({
  customerName, ticketCode, deviceName, pickupDeadline, trackingUrl,
}: PickupTicket): string {
  return `Halo Kak ${customerName}, unit untuk tiket ${ticketCode} (${deviceName}) yang dibatalkan sudah selesai dirakit ulang dan siap diambil kembali di toko.
- Batas Pengambilan: ${formatDeadline(pickupDeadline)} (5 hari kerja, di luar hari Minggu)

Detail tiket: ${trackingUrl}
Disclaimer: Mohon diambil sebelum batas waktu 5 hari kerja tersebut.`;
}

export function pickupReminderMessage({
  customerName, ticketCode, deviceName, pickupDeadline, trackingUrl, todayWib,
}: PickupTicket & { todayWib: string }): string {
  const formattedDeadline = formatDeadline(pickupDeadline);
  let deadline = `Tanggal ${formattedDeadline}`;
  if (pickupDeadline === todayWib) deadline = `Hari ini (${formattedDeadline})`;
  else if (pickupDeadline === nextCalendarDate(todayWib)) deadline = `Besok (${formattedDeadline})`;

  return `Halo Kak ${customerName}, mengingatkan bahwa unit servis tiket ${ticketCode} (${deviceName}) sudah siap diambil di ${shopName()}.
${deadline} adalah hari terakhir batas pengambilan 5 hari kerja. Mohon segera diambil ya Kak.

Link detail: ${trackingUrl}`;
}

export function pickupReceiptMessage({
  customerName, ticketCode, deviceName, payment, pickedUp = true,
}: Ticket & { payment?: { amount: number; method: "CASH" | "QRIS"; paidAt: string }; pickedUp?: boolean }): string {
  if (!payment) {
    return `Terima kasih Kak ${customerName}! Unit untuk tiket ${ticketCode} (${deviceName}) sudah diserahkan.`;
  }

  return `Terima kasih Kak ${customerName}! Pembayaran untuk tiket ${ticketCode} (${deviceName}) telah kami terima${pickedUp ? " dan unit sudah diserahkan" : ""}.
- Total Dibayar: Rp${amountFormatter.format(payment.amount)}
- Metode: ${payment.method}
- Waktu: ${paidAtFormatter.format(new Date(payment.paidAt))} WIB

Simpan pesan ini sebagai struk digital Anda. Semoga awet ya Kak!`;
}
