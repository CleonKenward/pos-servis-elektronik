import type { ReactNode } from "react";
import { StaffShell } from "@/components/staff/shell";
import { TechnicianRealtime } from "@/components/staff/realtime";

export default function Layout({ children }: { children: ReactNode }) {
  return <TechnicianRealtime><StaffShell role="technician">{children}</StaffShell></TechnicianRealtime>;
}
