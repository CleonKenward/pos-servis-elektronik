import type { OrderStatus, PaymentStatus } from "./state-machine";

export const statusLabel: Record<OrderStatus, string> = {
  BELUM_DIKERJAKAN: "Belum dikerjakan",
  PENGECEKAN: "Pengecekan",
  PEMBAHASAN_HARGA: "Pembahasan harga",
  DISETUJUI: "Disetujui",
  DALAM_PENGERJAAN: "Dalam pengerjaan",
  SELESAI: "Selesai",
  BATAL: "Batal",
  PENGEMBALIAN: "Pengembalian",
  SUDAH_DIAMBIL: "Sudah diambil",
  KEDALUWARSA: "Kedaluwarsa",
};

export const technicianStatuses: OrderStatus[] = [
  "DISETUJUI", "BELUM_DIKERJAKAN", "PENGECEKAN", "DALAM_PENGERJAAN", "BATAL",
];

export type QueueOrder = {
  id: number | string;
  ticket_code: string;
  device_name: string;
  status: OrderStatus;
  created_at: string;
  customer: { name: string; phone_wa: string } | null;
};

export type OrderDetail = QueueOrder & {
  initial_complaint: string;
  accessories: string | null;
  diagnosis: string | null;
  estimated_price: number;
  payment_status: PaymentStatus;
  pickup_deadline: string | null;
  order_photos: { id: number; stage: string; photo_url: string }[];
  status_logs: { id: number; status: OrderStatus; created_at: string; actor_type: string; notes: string | null }[];
  payments: {
    id: string;
    amount: number;
    method: "CASH" | "QRIS";
    status: "PENDING" | "PAID" | "EXPIRED";
    proof_image_url: string | null;
  }[];
};

export const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 2 });
const timestamp = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });
export const dateTime = (value: string) => `${timestamp.format(new Date(value))} WIB`;
