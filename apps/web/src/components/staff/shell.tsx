import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/ui/brand-mark";
import { BotHealth } from "./queue";
import { TechnicianSoundToggle } from "./realtime";
import { StaffNavigation } from "./tabs";

export function StaffShell({ role, children }: { role: "admin" | "technician"; children: ReactNode }) {
  return (
    <div className="staff-shell min-h-dvh">
      <a href="#staff-main" className="sr-only z-50 rounded-lg bg-card px-4 py-3 font-semibold text-primary focus:not-sr-only focus:fixed focus:left-3 focus:top-[calc(0.75rem+env(safe-area-inset-top))]">
        Lewati ke konten
      </a>
      <header className="brand-header sticky top-0 z-20 pt-[env(safe-area-inset-top)] shadow-[0_4px_14px_#0c3b2e22]">
        <div className="mx-auto flex min-h-16 max-w-screen-2xl items-center justify-between gap-2 [padding-inline:max(0.875rem,env(safe-area-inset-left))_max(0.875rem,env(safe-area-inset-right))] sm:gap-4 sm:[padding-inline:max(1.5rem,env(safe-area-inset-left))_max(1.5rem,env(safe-area-inset-right))]">
          <Link href={`/${role}`} className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-xl focus-visible:outline-accent">
            <BrandMark className="size-10 rounded-[0.8rem] ring-1 ring-white/25" />
            <span className="grid gap-0.5">
              <span className="text-[1.05rem] font-bold leading-none tracking-tight">POS Servis</span>
              <span className="text-xs font-medium text-[#dce9d9]">{role === "admin" ? "Admin / Kasir" : "Teknisi"}</span>
            </span>
          </Link>
          {role === "admin" ? <BotHealth /> : <TechnicianSoundToggle />}
        </div>
      </header>
      <div className="mx-auto max-w-screen-2xl md:grid md:min-h-[calc(100dvh-4rem-2px-env(safe-area-inset-top))] md:grid-cols-[12rem_minmax(0,1fr)] lg:grid-cols-[13.5rem_minmax(0,1fr)]">
        <aside className="fixed inset-x-0 bottom-0 z-30 border-t border-sage/40 bg-primary pt-1.5 shadow-[0_-6px_20px_#0c3b2e12] [padding-bottom:calc(0.375rem+env(safe-area-inset-bottom))] [padding-inline:max(0.5rem,env(safe-area-inset-left))_max(0.5rem,env(safe-area-inset-right))] md:static md:border-r md:border-t-0 md:bg-[#dfeadc] md:py-0 md:shadow-none md:[padding-inline:max(0.75rem,env(safe-area-inset-left))_0.75rem]">
          <div className="md:sticky md:top-[calc(4rem+2px+env(safe-area-inset-top))] md:pt-6">
            <StaffNavigation role={role} />
          </div>
        </aside>
        <main id="staff-main" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-6xl scroll-mt-[calc(5rem+env(safe-area-inset-top))] pt-4 [padding-bottom:calc(5.75rem+env(safe-area-inset-bottom))] [padding-inline:max(0.875rem,env(safe-area-inset-left))_max(0.875rem,env(safe-area-inset-right))] sm:pt-6 sm:[padding-inline:max(1.5rem,env(safe-area-inset-left))_max(1.5rem,env(safe-area-inset-right))] md:pb-8 md:[padding-inline:1.5rem_max(1.5rem,env(safe-area-inset-right))] lg:[padding-inline:2rem_max(2rem,env(safe-area-inset-right))]">
          {children}
        </main>
      </div>
    </div>
  );
}
