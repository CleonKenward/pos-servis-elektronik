"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { sendJson, StaffApiError, useStaffResource } from "@/lib/orders/staff-api";
import { dateTime, rupiah, statusLabel, type OrderDetail } from "@/lib/orders/staff-ui";
import type { OrderStatus } from "@/lib/orders/state-machine";
import { StatusBadge } from "./queue";
import { useOrderRevision } from "./realtime";
import { CashierPanel } from "./cashier";

type Action = { target: OrderStatus; label: string; notes?: string };
const technicianActions: Partial<Record<OrderStatus, Action>> = {
  BELUM_DIKERJAKAN: { target: "PENGECEKAN", label: "Mulai Pengecekan" },
  DISETUJUI: { target: "DALAM_PENGERJAAN", label: "Mulai Pengerjaan" },
  DALAM_PENGERJAAN: { target: "SELESAI", label: "Tandai Selesai (Siap Diambil)" },
  BATAL: { target: "PENGEMBALIAN", label: "Selesai Rakit Ulang (Siap Diambil)" },
};
const manualActions: Action[] = [
  { target: "DISETUJUI", label: "Setuju (Manual WA)", notes: "Customer menyetujui harga melalui WhatsApp." },
  { target: "BATAL", label: "Batal (Manual WA)", notes: "Customer membatalkan servis melalui WhatsApp." },
];
const actors: Record<string, string> = { ADMIN: "Admin", TECHNICIAN: "Teknisi", CUSTOMER: "Customer", SYSTEM: "Sistem" };

function PhotoGallery({ photos }: { photos: OrderDetail["order_photos"] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<{ url: string; alt: string }>();
  return <section className="staff-card detail-section">
    <h2>Foto kondisi awal</h2>
    {photos.length ? <ul className="detail-photos">
      {photos.map((photo, index) => {
        const alt = `Foto kondisi awal ${index + 1}`;
        return <li key={photo.id}><button type="button" onClick={() => {
          setSelected({ url: photo.photo_url, alt });
          dialog.current?.showModal();
        }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Preserves support for existing photo URLs from multiple hosts. */}
          <img src={photo.photo_url} alt={alt} loading="lazy" />
        </button></li>;
      })}
    </ul> : <p className="muted-text">Belum ada foto kondisi awal.</p>}
    <dialog ref={dialog} className="photo-dialog" aria-label="Foto kondisi awal">
      <form method="dialog"><button className="staff-button secondary">Tutup foto</button></form>
      {selected && (
        // eslint-disable-next-line @next/next/no-img-element -- Uses the same stored URL as the thumbnail.
        <img src={selected.url} alt={selected.alt} />
      )}
    </dialog>
  </section>;
}

export function StaffOrderDetail({ id, role }: { id: string; role: "admin" | "technician" }) {
  const path = `/api/orders/${encodeURIComponent(id)}`;
  const [refresh, setRefresh] = useState(0);
  const revision = useOrderRevision() + refresh;
  const result = useStaffResource<OrderDetail>(path, revision);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<Action>();
  const order = result?.data;
  const admin = role === "admin";
  const locked = submitting || result?.revision !== revision;
  const technicianAction = order && !admin ? technicianActions[order.status] : undefined;
  const showCashier = admin && order && (order.status === "SELESAI" || order.status === "PENGEMBALIAN");

  async function submitMutation(endpoint: "status" | "quote" | "payments", body: unknown) {
    setSubmitting(true);
    setConfirm(undefined);
    setMessage("");
    setError("");
    try {
      await sendJson(`${path}/${endpoint}`, endpoint === "status" ? "PATCH" : "POST", body);
      setMessage(endpoint === "quote" ? "Penawaran tersimpan."
        : endpoint === "payments" ? "Pembayaran lunas tercatat." : "Status tiket diperbarui.");
      setRefresh((last) => last + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Perubahan gagal disimpan.");
      if (err instanceof StaffApiError && err.status === 409) setRefresh((last) => last + 1);
    } finally {
      setSubmitting(false);
    }
  }

  function act(action: Action) {
    void submitMutation("status", { targetStatus: action.target, notes: action.notes });
  }

  function submitQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void submitMutation("quote", { diagnosis: data.get("diagnosis"), estimatedPrice: Number(data.get("estimatedPrice")) });
  }

  return <>
    <Link className="staff-back" href={`/${role}`}>‹ Kembali ke antrean</Link>
    {!result && <p className="staff-card" role="status">Memuat tiket…</p>}
    {result?.error && <div className="staff-card"><p role="alert">{result.error}</p><button className="staff-button secondary" onClick={() => setRefresh((last) => last + 1)}>Muat ulang</button></div>}
    {order && <>
      <div className="staff-heading detail-heading">
        <div><span className="ticket-code">{order.ticket_code}</span><h1>{order.device_name}</h1><p>{order.customer?.name ?? "Customer"}{admin && order.customer?.phone_wa ? ` · ${order.customer.phone_wa}` : ""}</p></div>
        <StatusBadge status={order.status} />
      </div>
      <div className="detail-grid">
        <div className="detail-stack">
          <section className="staff-card detail-section">
            <h2>Informasi servis</h2>
            <dl className="detail-facts">
              <div><dt>Keluhan awal</dt><dd>{order.initial_complaint}</dd></div>
              <div><dt>Kelengkapan</dt><dd>{order.accessories || "Tidak ada"}</dd></div>
              {order.diagnosis && <><div><dt>Diagnosa</dt><dd>{order.diagnosis}</dd></div><div><dt>Estimasi harga</dt><dd>{rupiah.format(order.estimated_price)}</dd></div></>}
              {order.pickup_deadline && <div><dt>Batas pengambilan</dt><dd>{order.pickup_deadline}</dd></div>}
            </dl>
          </section>
          <PhotoGallery photos={order.order_photos.filter((photo) => photo.stage === "DROP_OFF")} />
        </div>
        <div className="detail-stack">
          {(technicianAction || (!admin && order.status === "PENGECEKAN") || (admin && order.status === "PEMBAHASAN_HARGA") || confirm || message || error) &&
            <section className="staff-card detail-section">
              <h2>Aksi tiket</h2>
              {error && <p className="staff-error" role="alert">{error}</p>}
              {message && <p className="staff-success" role="status">{message}</p>}
              {technicianAction && <button type="button" className="staff-button primary" disabled={locked} onClick={() => act(technicianAction)}>{technicianAction.label}</button>}
              {!admin && order.status === "PENGECEKAN" && <form onSubmit={submitQuote} className="intake-section">
                <label>Diagnosa kerusakan<textarea name="diagnosis" rows={3} required /></label>
                <label>Estimasi harga (Rp)<input name="estimatedPrice" type="number" inputMode="decimal" min="0" max="9999999999.99" step="0.01" required /></label>
                <button className="staff-button primary" disabled={locked}>Kirim Harga ke Customer</button>
              </form>}
              {admin && order.status === "PEMBAHASAN_HARGA" && <div className="manual-actions">
                {manualActions.map((action) => <button key={action.target} type="button" className={`staff-button ${action.target === "BATAL" ? "danger" : "primary"}`} disabled={locked} onClick={() => setConfirm(action)}>{action.label}</button>)}
              </div>}
              {confirm && <div className="confirm-action">
                <p>Simpan keputusan untuk <strong>{order.ticket_code}</strong>?</p>
                <div className="manual-actions">
                  <button type="button" className={`staff-button ${confirm.target === "BATAL" ? "danger" : "primary"}`} disabled={locked} onClick={() => act(confirm)}>{confirm.label}</button>
                  <button type="button" className="staff-button secondary" onClick={() => setConfirm(undefined)}>Kembali</button>
                </div>
              </div>}
            </section>}
          {showCashier && <CashierPanel order={order} locked={locked}
            onPayment={(payment) => void submitMutation("payments", payment)}
            onPickup={() => act({ target: "SUDAH_DIAMBIL", label: "Simpan Pengambilan" })}
            onRefresh={() => setRefresh((last) => last + 1)}
          />}
          <section className="staff-card detail-section">
            <h2>Riwayat status</h2>
            {order.status_logs.length ? <ol className="timeline">
              {order.status_logs.map((entry) => <li key={entry.id}>
                <strong>{statusLabel[entry.status]}</strong>
                <small>{dateTime(entry.created_at)} · {actors[entry.actor_type] ?? entry.actor_type}</small>
                {entry.notes && <p>{entry.notes}</p>}
              </li>)}
            </ol> : <p className="muted-text">Belum ada catatan status.</p>}
          </section>
        </div>
      </div>
    </>}
  </>;
}
