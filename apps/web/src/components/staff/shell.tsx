import Link from "next/link";
import type { ReactNode } from "react";
import { logout } from "@/app/actions";
import { StaffNavigation } from "./tabs";

export function StaffShell({ role, children }: { role: "admin" | "technician"; children: ReactNode }) {
  return <div className="staff-shell">
    <header className="staff-header">
      <Link href={`/${role}`} className="staff-brand"><span aria-hidden="true">S</span> POS Servis</Link>
      <span className="staff-role">{role === "admin" ? "Admin / Kasir" : "Teknisi"}</span>
    </header>
    <div className="staff-frame">
      <aside className="staff-sidebar">
        <StaffNavigation role={role} />
        <form action={logout}><button className="staff-button secondary">Keluar</button></form>
      </aside>
      <main className="staff-content">{children}</main>
    </div>
  </div>;
}
