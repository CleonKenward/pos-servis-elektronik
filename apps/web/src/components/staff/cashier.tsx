"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { rupiah, type OrderDetail } from "@/lib/orders/staff-ui";
import { secondaryButton, workspaceCard, WorkspaceSectionHeading } from "./workspace-ui";

type CashierPayment = {
  method: "CASH" | "QRIS";
  amount: number;
  paymentId?: string;
  markAsPickedUp: boolean;
};

const paymentOption = "flex min-h-12 min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border border-[#788a77] bg-card px-3 py-2.5 text-sm font-semibold text-foreground hover:bg-[#eef2eb] has-[:checked]:border-primary has-[:checked]:bg-[#e8efe5] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60";
const paymentRadio = "size-4 shrink-0 accent-primary";

export function CashierPanel({ order, locked, onPayment, onPickup, onRefresh }: {
  order: OrderDetail;
  locked: boolean;
  onPayment: (payment: CashierPayment) => void;
  onPickup: () => void;
  onRefresh: () => void;
}) {
  const [method, setMethod] = useState<CashierPayment["method"]>("CASH");
  const returning = order.status === "PENGEMBALIAN";
  const paid = order.payment_status === "PAID";
  const pending = order.payments.find((payment) => payment.method === "QRIS" && payment.status === "PENDING");
  const invalidSelection = method === "QRIS" && !pending?.proof_image_url;

  function pay(markAsPickedUp: boolean) {
    if (locked || invalidSelection) return;
    onPayment({ method, amount: order.estimated_price, markAsPickedUp, paymentId: method === "QRIS" ? pending?.id : undefined });
  }

  return <section className={`${workspaceCard} grid gap-4`} aria-labelledby="cashier-heading">
    <WorkspaceSectionHeading id="cashier-heading" icon="wallet">Pembayaran &amp; pengambilan</WorkspaceSectionHeading>
    {returning || paid ? <>
      <p className="flex items-center gap-2 rounded-xl bg-[#e8efe5] p-3 text-sm font-semibold text-primary">
        <Icon name="check-circle" className="size-4 shrink-0" />{returning ? "Pengembalian tanpa biaya" : "Tagihan sudah lunas"}
      </p>
      <Button type="button" className="w-full gap-2 py-3" disabled={locked} onClick={onPickup}>
        <Icon name="package" className="size-4 shrink-0" />
        {returning ? "Konfirmasi Barang Sudah Diambil Kembali" : "Konfirmasi Barang Sudah Diambil"}
      </Button>
    </> : <>
      <dl className="rounded-xl bg-[#e8efe5] p-4 text-primary">
        <dt className="text-sm font-semibold">Tagihan servis</dt>
        <dd className="mt-1 break-words text-2xl font-bold leading-tight tabular-nums [overflow-wrap:anywhere]">{rupiah.format(order.estimated_price)}</dd>
      </dl>
      <fieldset className="min-w-0" disabled={locked}>
        <legend className="mb-2 text-sm font-semibold">Metode pembayaran</legend>
        <div className="grid grid-cols-2 gap-2">
          <label className={paymentOption}>
            <input className={paymentRadio} type="radio" name="payment-method" checked={method === "CASH"} onChange={() => setMethod("CASH")} />
            Tunai
          </label>
          <label className={paymentOption}>
            <input className={paymentRadio} type="radio" name="payment-method" checked={method === "QRIS"} onChange={() => setMethod("QRIS")} disabled={!pending?.proof_image_url} aria-describedby="qris-proof-status" />
            QRIS
          </label>
        </div>
      </fieldset>
      <div className="grid gap-1.5 rounded-xl border border-border bg-background p-3">
        <p id="qris-proof-status" className="text-sm text-muted-foreground" aria-live="polite">
          {pending?.proof_image_url ? "Bukti QRIS siap diperiksa." : pending
            ? "Bukti QRIS belum dapat dibuka. Perbarui untuk mencoba lagi."
            : "Pelanggan belum mengirim bukti QRIS."}
        </p>
        <div className="flex flex-wrap gap-x-3">
          {pending?.proof_image_url && <a className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-semibold text-primary hover:underline" href={pending.proof_image_url} target="_blank" rel="noreferrer">
            Lihat bukti QRIS<Icon name="external-link" className="size-4" />
          </a>}
          <Button type="button" className="bg-transparent p-0 text-primary hover:bg-transparent hover:underline" disabled={locked} onClick={onRefresh}>Perbarui bukti QRIS</Button>
        </div>
      </div>
      <div className="grid gap-2">
        <Button type="button" disabled={locked || invalidSelection} onClick={() => pay(true)}>
          <Icon name="check" className="size-4 shrink-0" />Tandai lunas &amp; sudah diambil
        </Button>
        <Button type="button" className={secondaryButton} disabled={locked || invalidSelection} onClick={() => pay(false)}>
          {method === "QRIS" ? "Verifikasi lunas saja" : "Catat pembayaran tunai saja"}
        </Button>
      </div>
    </>}
  </section>;
}
