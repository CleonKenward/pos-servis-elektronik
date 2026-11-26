"use client";

import { useState } from "react";
import { rupiah, type OrderDetail } from "@/lib/orders/staff-ui";

type CashierPayment = {
  method: "CASH" | "QRIS";
  amount: number;
  paymentId?: string;
  markAsPickedUp: boolean;
};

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

  return <section className="staff-card detail-section" aria-labelledby="cashier-heading">
    <h2 id="cashier-heading">Kasir POS</h2>
    {returning || paid ? <>
      <p className="text-sm font-semibold">{returning ? "Pengembalian tanpa biaya" : "LUNAS"}</p>
      <button type="button" className="staff-button primary" disabled={locked} onClick={onPickup}>
        {returning ? "Konfirmasi Barang Sudah Diambil Kembali" : "Konfirmasi Barang Sudah Diambil"}
      </button>
    </> : <>
      <p>Tagihan servis <strong>{rupiah.format(order.estimated_price)}</strong></p>
      <fieldset className="grid gap-1" disabled={locked}>
        <legend className="text-sm font-semibold">Metode pembayaran</legend>
        <label className="flex min-h-11 items-center gap-2">
          <input className="size-4 min-h-0 shrink-0 p-0" type="radio" name="payment-method" checked={method === "CASH"} onChange={() => setMethod("CASH")} /> Tunai (Cash)
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input className="size-4 min-h-0 shrink-0 p-0" type="radio" name="payment-method" checked={method === "QRIS"} onChange={() => setMethod("QRIS")} disabled={!pending?.proof_image_url} /> Verifikasi Bukti QRIS
        </label>
      </fieldset>
      <div className="manual-actions">
        {pending?.proof_image_url && (
          <a className="staff-button secondary" href={pending.proof_image_url} target="_blank" rel="noreferrer">Lihat Bukti QRIS</a>
        )}
        <button type="button" className="staff-button secondary" disabled={locked} onClick={onRefresh}>Perbarui Bukti QRIS</button>
      </div>
      {!pending && <p className="muted-text">Customer belum mengirim bukti QRIS.</p>}
      {pending && !pending.proof_image_url && <p className="muted-text">Bukti QRIS belum dapat dibuka. Perbarui bukti untuk mencoba lagi.</p>}
      <div className="manual-actions">
        <button type="button" className="staff-button secondary" disabled={locked || invalidSelection} onClick={() => pay(false)}>
          {method === "QRIS" ? "Verifikasi Lunas" : "Catat Pembayaran Tunai"}
        </button>
        <button type="button" className="staff-button primary" disabled={locked || invalidSelection} onClick={() => pay(true)}>
          Tandai Lunas &amp; Sudah Diambil
        </button>
      </div>
    </>}
  </section>;
}
