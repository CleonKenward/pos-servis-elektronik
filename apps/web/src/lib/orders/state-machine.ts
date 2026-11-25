export const ORDER_STATUSES = [
  "BELUM_DIKERJAKAN",
  "PENGECEKAN",
  "PEMBAHASAN_HARGA",
  "DISETUJUI",
  "DALAM_PENGERJAAN",
  "SELESAI",
  "BATAL",
  "PENGEMBALIAN",
  "SUDAH_DIAMBIL",
  "KEDALUWARSA",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type ActorType = "ADMIN" | "TECHNICIAN" | "CUSTOMER" | "SYSTEM";
export type PaymentStatus = "UNPAID" | "PAID";

const transitions: Record<OrderStatus, {
  from: readonly (OrderStatus | null)[];
  actors: readonly ActorType[];
}> = {
  BELUM_DIKERJAKAN: { from: [null], actors: ["ADMIN"] },
  PENGECEKAN: { from: ["BELUM_DIKERJAKAN"], actors: ["TECHNICIAN"] },
  PEMBAHASAN_HARGA: { from: ["PENGECEKAN"], actors: ["ADMIN", "TECHNICIAN"] },
  DISETUJUI: { from: ["PEMBAHASAN_HARGA"], actors: ["CUSTOMER", "ADMIN", "TECHNICIAN"] },
  DALAM_PENGERJAAN: { from: ["DISETUJUI"], actors: ["TECHNICIAN"] },
  SELESAI: { from: ["DALAM_PENGERJAAN"], actors: ["TECHNICIAN"] },
  BATAL: { from: ["PEMBAHASAN_HARGA"], actors: ["CUSTOMER", "ADMIN", "TECHNICIAN", "SYSTEM"] },
  PENGEMBALIAN: { from: ["BATAL"], actors: ["TECHNICIAN"] },
  SUDAH_DIAMBIL: { from: ["SELESAI", "PENGEMBALIAN"], actors: ["ADMIN"] },
  KEDALUWARSA: { from: ["SELESAI", "PENGEMBALIAN"], actors: ["SYSTEM"] },
};

type TransitionResult =
  | { valid: true }
  | { valid: false; reason: "INVALID_TRANSITION" | "FORBIDDEN" | "PAYMENT_REQUIRED" };

export function isOrderStatus(value: unknown): value is OrderStatus {
  return ORDER_STATUSES.some((status) => status === value);
}

export function validateTransition(
  from: OrderStatus | null,
  to: OrderStatus,
  actor: ActorType,
  paymentStatus?: PaymentStatus,
): TransitionResult {
  const rule = transitions[to];
  if (!rule.from.includes(from)) return { valid: false, reason: "INVALID_TRANSITION" };
  if (!rule.actors.includes(actor)) return { valid: false, reason: "FORBIDDEN" };
  if (from === "SELESAI" && to === "SUDAH_DIAMBIL" && paymentStatus !== "PAID") {
    return { valid: false, reason: "PAYMENT_REQUIRED" };
  }
  return { valid: true };
}
