import { describe, expect, it } from "vitest";
import {
  isOrderStatus,
  ORDER_STATUSES,
  validateTransition,
  type ActorType,
  type OrderStatus,
  type PaymentStatus,
} from "./state-machine";

type TransitionCase = [OrderStatus | null, OrderStatus, ActorType, PaymentStatus?];

describe("validateTransition", () => {
  const validCases: TransitionCase[] = [
    [null, "BELUM_DIKERJAKAN", "ADMIN"],
    ["BELUM_DIKERJAKAN", "PENGECEKAN", "TECHNICIAN"],
    ["PENGECEKAN", "PEMBAHASAN_HARGA", "TECHNICIAN"],
    ["PENGECEKAN", "PEMBAHASAN_HARGA", "ADMIN"],
    ["PEMBAHASAN_HARGA", "DISETUJUI", "CUSTOMER"],
    ["PEMBAHASAN_HARGA", "DISETUJUI", "ADMIN"],
    ["PEMBAHASAN_HARGA", "DISETUJUI", "TECHNICIAN"],
    ["DISETUJUI", "DALAM_PENGERJAAN", "TECHNICIAN"],
    ["DALAM_PENGERJAAN", "SELESAI", "TECHNICIAN"],
    ["PEMBAHASAN_HARGA", "BATAL", "CUSTOMER"],
    ["PEMBAHASAN_HARGA", "BATAL", "ADMIN"],
    ["PEMBAHASAN_HARGA", "BATAL", "TECHNICIAN"],
    ["PEMBAHASAN_HARGA", "BATAL", "SYSTEM"],
    ["BATAL", "PENGEMBALIAN", "TECHNICIAN"],
    ["SELESAI", "SUDAH_DIAMBIL", "ADMIN", "PAID"],
    ["PENGEMBALIAN", "SUDAH_DIAMBIL", "ADMIN", "UNPAID"],
    ["SELESAI", "KEDALUWARSA", "SYSTEM"],
    ["PENGEMBALIAN", "KEDALUWARSA", "SYSTEM"],
  ];

  it.each(validCases)("allows %s to %s by %s", (...transition) => {
    expect(validateTransition(...transition)).toEqual({ valid: true });
  });

  const invalidStatusCases: TransitionCase[] = [
    [null, "PENGECEKAN", "TECHNICIAN"],
    ["BELUM_DIKERJAKAN", "BELUM_DIKERJAKAN", "ADMIN"],
    ["BELUM_DIKERJAKAN", "DISETUJUI", "ADMIN"],
    ["PENGECEKAN", "DALAM_PENGERJAAN", "TECHNICIAN"],
    ["DISETUJUI", "BATAL", "CUSTOMER"],
    ["SUDAH_DIAMBIL", "KEDALUWARSA", "SYSTEM"],
    ["KEDALUWARSA", "SUDAH_DIAMBIL", "ADMIN", "PAID"],
  ];

  it.each(invalidStatusCases)("rejects %s to %s by %s", (...transition) => {
    expect(validateTransition(...transition)).toEqual({ valid: false, reason: "INVALID_TRANSITION" });
  });

  const forbiddenCases: TransitionCase[] = [
    [null, "BELUM_DIKERJAKAN", "TECHNICIAN"],
    ["BELUM_DIKERJAKAN", "PENGECEKAN", "ADMIN"],
    ["PENGECEKAN", "PEMBAHASAN_HARGA", "CUSTOMER"],
    ["PEMBAHASAN_HARGA", "DISETUJUI", "SYSTEM"],
    ["DISETUJUI", "DALAM_PENGERJAAN", "CUSTOMER"],
    ["SELESAI", "SUDAH_DIAMBIL", "TECHNICIAN", "PAID"],
    ["PENGEMBALIAN", "KEDALUWARSA", "ADMIN"],
  ];

  it.each(forbiddenCases)("forbids %s to %s by %s", (...transition) => {
    expect(validateTransition(...transition)).toEqual({ valid: false, reason: "FORBIDDEN" });
  });

  it("requires payment for pickup after a successful repair", () => {
    expect(validateTransition("SELESAI", "SUDAH_DIAMBIL", "ADMIN", "UNPAID")).toEqual({
      valid: false,
      reason: "PAYMENT_REQUIRED",
    });
  });
});

it("accepts the ten statuses and rejects unknown input", () => {
  expect(ORDER_STATUSES).toHaveLength(10);
  expect(ORDER_STATUSES.every(isOrderStatus)).toBe(true);
  expect(isOrderStatus("selesai")).toBe(false);
  expect(isOrderStatus(null)).toBe(false);
});
