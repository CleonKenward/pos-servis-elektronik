"use client";

import { useActionState, useState } from "react";
import { BrandMark } from "@/components/ui/brand-mark";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { login } from "../actions";

const fieldClass = "h-12 w-full rounded-xl border border-[#788a77] bg-card pl-11 pr-3 text-base text-foreground placeholder:text-muted-foreground";

export default function LoginPage() {
  const [error, action, pending] = useActionState(login, "");
  const [passwordVisible, setPasswordVisible] = useState(false);

  return (
    <main className="mx-auto grid min-h-dvh max-w-[100rem] grid-rows-[auto_1fr] items-start md:grid-cols-[minmax(0,1.04fr)_minmax(0,1fr)] md:grid-rows-1 md:items-stretch md:gap-6 md:p-4 lg:p-6">
      <aside
        aria-label="POS Servis Elektronik"
        className="relative overflow-hidden bg-primary pb-16 pt-[max(1.25rem,env(safe-area-inset-top))] text-primary-foreground [padding-inline:max(1.25rem,env(safe-area-inset-left))_max(1.25rem,env(safe-area-inset-right))] sm:[padding-inline:max(2.5rem,env(safe-area-inset-left))_max(2.5rem,env(safe-area-inset-right))] md:flex md:min-h-[calc(100dvh-2rem)] md:flex-col md:rounded-[2rem] md:pb-9 md:pt-9 lg:px-12"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_#315b44_0%,_transparent_61%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-28 size-72 rounded-full border border-white/15 shadow-[0_0_0_28px_#ffffff0d,0_0_0_57px_#ffffff0a,0_0_0_85px_#ffffff08] md:-right-20 md:-top-24 md:size-[31rem]"
        />

        <div className="relative flex items-center gap-3">
          <BrandMark className="size-12 rounded-[0.95rem]" />
          <div>
            <p className="text-lg font-bold leading-tight tracking-tight">POS Servis</p>
            <p className="text-sm text-[#d8e5d9]">Servis Elektronik</p>
          </div>
        </div>

        <div className="relative mt-auto hidden py-12 md:block">
          <div className="mb-9 inline-grid place-items-center rounded-[1.75rem] border border-white/20 bg-white/10 p-2.5">
            <BrandMark className="size-28 rounded-[1.3rem] lg:size-36" />
          </div>
          <p className="max-w-[12ch] text-balance text-4xl font-semibold leading-[1.08] tracking-[-0.055em] lg:text-6xl">
            Kelola servis dalam satu tempat.
          </p>
          <p className="mt-5 max-w-xs text-pretty text-base leading-relaxed text-[#d8e5d9]">
            Terima perangkat, pantau perbaikan, dan catat pembayaran.
          </p>
        </div>
      </aside>

      <div className="relative -mt-7 w-full pb-[max(1.5rem,env(safe-area-inset-bottom))] [padding-inline:max(1rem,env(safe-area-inset-left))_max(1rem,env(safe-area-inset-right))] sm:[padding-inline:max(2rem,env(safe-area-inset-left))_max(2rem,env(safe-area-inset-right))] md:m-0 md:grid md:place-items-center md:py-10 md:[padding-inline:1rem_max(1rem,env(safe-area-inset-right))] lg:px-8">
        <section aria-labelledby="login-title" className="mx-auto w-full max-w-md rounded-[1.75rem] border border-border bg-card p-5 shadow-[0_10px_35px_#162d2510] sm:p-8 md:border-0 md:bg-transparent md:shadow-none">
          <div className="mb-6 grid size-11 place-items-center rounded-xl bg-muted text-primary">
            <Icon name="lock" className="size-5" />
          </div>
          <h1 id="login-title" className="text-balance text-[1.85rem] font-bold leading-tight tracking-[-0.05em] sm:text-4xl">Masuk sebagai staf</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">Gunakan akun yang diberikan oleh admin toko.</p>

          <form action={action} className="mt-7 grid gap-4" aria-busy={pending}>
            <div className="grid gap-2">
              <label htmlFor="staff-email" className="text-sm font-semibold">Email</label>
              <div className="relative">
                <Icon name="mail" className="pointer-events-none absolute left-3.5 top-3.5 size-5 text-muted-foreground" />
                <input id="staff-email" name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} className={fieldClass} required />
              </div>
            </div>

            <div className="grid gap-2">
              <label htmlFor="staff-password" className="text-sm font-semibold">Kata sandi</label>
              <div className="relative">
                <Icon name="lock" className="pointer-events-none absolute left-3.5 top-3.5 size-5 text-muted-foreground" />
                <input id="staff-password" name="password" type={passwordVisible ? "text" : "password"} autoComplete="current-password" autoCapitalize="none" spellCheck={false} className={cn(fieldClass, "pr-14")} required />
                <button
                  type="button"
                  aria-label={passwordVisible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  aria-controls="staff-password"
                  className="absolute inset-y-0.5 right-0.5 grid min-w-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-primary"
                  onClick={() => setPasswordVisible(!passwordVisible)}
                >
                  <Icon name={passwordVisible ? "eye-off" : "eye"} className="size-5" />
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-900">
                <Icon name="alert-circle" className="mt-0.5 size-4 shrink-0" />
                {error}
              </p>
            )}

            <Button type="submit" disabled={pending} className="mt-1 min-h-12 w-full">
              {pending ? (
                <>
                  <Icon name="loader" className="size-4 motion-safe:animate-spin" />
                  Memeriksa…
                </>
              ) : (
                <>
                  Masuk
                  <Icon name="arrow-right" className="size-4" />
                </>
              )}
            </Button>
          </form>
        </section>
      </div>
    </main>
  );
}
