"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function StaffNavigation({ role }: { role: "admin" | "technician" }) {
  const path = usePathname();
  const home = `/${role}`;
  const intake = "/admin/orders/new";
  const reports = "/admin/reports";
  return <nav aria-label="Navigasi staf">
    <Link href={home} aria-current={path !== intake && path !== reports ? "page" : undefined}><span aria-hidden="true">≡</span> Antrean</Link>
    {role === "admin" && <>
      <Link href={intake} aria-current={path === intake ? "page" : undefined}><span aria-hidden="true">+</span> Terima Barang</Link>
      <Link href={reports} aria-current={path === reports ? "page" : undefined}><span aria-hidden="true">▤</span> Rekap</Link>
    </>}
  </nav>;
}
