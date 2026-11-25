import { describe, expect, it } from "vitest";
import { routeRedirect, staffHome } from "./auth";

describe("akses staf", () => {
  it.each([
    ["ADMIN", "/login", "/admin"],
    ["TECHNICIAN", "/", "/technician"],
    ["TECHNICIAN", "/admin/orders", "/technician"],
    ["ADMIN", "/technician", "/admin"],
    ["ADMIN", "/admin/reports", null],
    ["TECHNICIAN", "/technician", null],
    [null, "/admin", "/login"],
    ["CUSTOMER", "/technician", "/login"],
    [null, "/login", null],
  ])("%s pada %s menuju %s", (role, path, expected) => {
    expect(routeRedirect(path!, staffHome(role))).toBe(expected);
  });
});
