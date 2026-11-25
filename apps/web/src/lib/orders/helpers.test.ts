import { describe, expect, it } from "vitest";
import {
  addWorkingDaysSkipSunday,
  formatJakartaDate,
  generateTicketCode,
  generateTrackingToken,
  normalizePhoneWa,
} from "./helpers";

describe("addWorkingDaysSkipSunday", () => {
  it.each([
    ["2026-11-20T10:30:00.000Z", 2, "2026-11-23T10:30:00.000Z"],
    ["2026-11-20T10:30:00.000Z", 3, "2026-11-24T10:30:00.000Z"],
    ["2026-11-20T17:15:00.000Z", 1, "2026-11-22T17:15:00.000Z"],
    ["2026-11-20T17:15:00.000Z", 4, "2026-11-25T17:15:00.000Z"],
    ["2026-11-20T17:15:00.000Z", 5, "2026-11-26T17:15:00.000Z"],
    ["2026-11-20T10:30:00.000Z", 8, "2026-11-30T10:30:00.000Z"],
  ])("starts at %s and adds %i working days in WIB to reach %s", (start, workingDays, expected) => {
    const startDate = new Date(start);
    expect(addWorkingDaysSkipSunday(startDate, workingDays).toISOString()).toBe(expected);
    expect(startDate.toISOString()).toBe(start);
  });

  it("returns a copy when adding zero working days", () => {
    const sunday = new Date("2026-11-22T09:30:00+07:00");
    const result = addWorkingDaysSkipSunday(sunday, 0);
    expect(result).toEqual(sunday);
    expect(result).not.toBe(sunday);
  });
});

describe("normalizePhoneWa", () => {
  it.each(["081234567890", "81234567890", "+62 812-3456-7890", "6281234567890"])(
    "normalizes %s to the stored format",
    (phone) => expect(normalizePhoneWa(phone)).toBe("6281234567890"),
  );

  it.each(["", "1234567890", "+1 812-3456-7890", "0812-345a-7890", "0812345", "6281234567890123"])(
    "rejects malformed or out-of-range numbers such as %s",
    (phone) => expect(normalizePhoneWa(phone)).toBeNull(),
  );
});

it("formats the Jakarta date and ticket month at the WIB month boundary", () => {
  const date = new Date("2026-11-30T17:00:00.000Z");
  expect(formatJakartaDate(date)).toBe("2026-12-01");
  expect(generateTicketCode(date, 5)).toBe("SRV-2612-005");
  expect(generateTicketCode(date, 1000)).toBe("SRV-2612-1000");
});

it("generates a distinct 32-character hexadecimal tracking token", () => {
  const token = generateTrackingToken();
  expect(token).toMatch(/^[a-f0-9]{32}$/);
  expect(generateTrackingToken()).not.toBe(token);
});
