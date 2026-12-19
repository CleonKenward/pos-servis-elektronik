"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/actions";
import { Icon } from "@/components/ui/icon";

const itemClass = "flex min-h-14 w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1 text-center text-[11px] font-semibold leading-tight text-[#dce9d9] transition-colors hover:bg-white/10 hover:text-primary-foreground focus-visible:outline-accent motion-reduce:transition-none md:min-h-11 md:flex-row md:justify-start md:gap-3 md:px-3 md:py-2 md:text-left md:text-sm md:text-primary md:hover:bg-sage/20 md:hover:text-primary md:focus-visible:outline-primary";

export function StaffNavigation({ role }: { role: "admin" | "technician" }) {
  const pathname = usePathname();
  const home = `/${role}`;
  const items = [
    { href: home, label: "Antrean", icon: "list" },
    ...(role === "admin" ? [
      { href: "/admin/orders/new", label: "Terima barang", icon: "plus" },
      { href: "/admin/reports", label: "Rekap", icon: "chart" },
    ] as const : []),
  ] as const;

  return (
    <nav aria-label="Navigasi staf" className="grid auto-cols-fr grid-flow-col gap-1 md:grid-flow-row md:gap-2">
      {items.map(({ href, label, icon }) => {
        const current = pathname === href;
        const active = current || (href === home && pathname.includes("/orders/") && pathname !== "/admin/orders/new");
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : active ? "location" : undefined}
            className={`${itemClass} aria-[current]:bg-accent aria-[current]:text-accent-foreground md:aria-[current]:bg-primary md:aria-[current]:text-primary-foreground`}
          >
            <Icon name={icon} className="size-5 shrink-0" />
            <span>{label}</span>
          </Link>
        );
      })}
      <form action={logout} className="md:mt-4 md:border-t md:border-sage/40 md:pt-4">
        <button type="submit" className={itemClass}>
          <Icon name="log-out" className="size-5 shrink-0" />
          <span>Keluar</span>
        </button>
      </form>
    </nav>
  );
}
