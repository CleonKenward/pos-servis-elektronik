import type { ReactNode } from "react";
import { BrandMark } from "@/components/ui/brand-mark";
import { Icon } from "@/components/ui/icon";

export function TrackingShell({ shopName, children, action }: {
  shopName: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="brand-header pt-[env(safe-area-inset-top)] shadow-[0_4px_14px_#0c3b2e22]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 py-3 [padding-inline:max(1rem,env(safe-area-inset-left))_max(1rem,env(safe-area-inset-right))] sm:[padding-inline:max(1.5rem,env(safe-area-inset-left))_max(1.5rem,env(safe-area-inset-right))]">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark className="size-10 shrink-0 ring-1 ring-white/25" />
            <div className="min-w-0">
              <p className="break-words text-sm font-bold leading-tight sm:text-base">{shopName}</p>
              <p className="mt-0.5 text-xs text-[#dce9d9]">Pelacakan servis</p>
            </div>
          </div>
          {action}
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-5xl gap-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-5 [padding-inline:max(1rem,env(safe-area-inset-left))_max(1rem,env(safe-area-inset-right))] sm:gap-5 sm:pt-8 sm:[padding-inline:max(1.5rem,env(safe-area-inset-left))_max(1.5rem,env(safe-area-inset-right))]">
        {children}
      </main>
    </div>
  );
}

export function TrackingUnavailable({ title, description }: { title: string; description: string }) {
  return (
    <TrackingShell shopName={process.env.SHOP_NAME?.trim() || "Servis Elektronik"}>
      <section className="mx-auto mt-8 w-full max-w-lg rounded-3xl border border-border bg-card p-6 sm:p-8">
        <span className="mb-5 inline-grid size-12 place-items-center rounded-2xl bg-accent text-accent-foreground">
          <Icon name="alert-circle" className="size-6" />
        </span>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
      </section>
    </TrackingShell>
  );
}
