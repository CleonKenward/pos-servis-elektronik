"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { sendJson, StaffApiError, useStaffResource } from "@/lib/orders/staff-api";
import { dateTime, rupiah, statusLabel, type OrderDetail } from "@/lib/orders/staff-ui";
import type { OrderStatus } from "@/lib/orders/state-machine";
import { StatusBadge } from "./queue";
import { useOrderRevision } from "./realtime";
import { CashierPanel } from "./cashier";
import { backLink, secondaryButton, workspaceCard, workspaceField, WorkspaceSectionHeading } from "./workspace-ui";

type Action = { target: OrderStatus; label: string; notes?: string };
const technicianActions: Partial<Record<OrderStatus, Action>> = {
  BELUM_DIKERJAKAN: { target: "PENGECEKAN", label: "Mulai Pengecekan" },
  DISETUJUI: { target: "DALAM_PENGERJAAN", label: "Mulai Pengerjaan" },
  DALAM_PENGERJAAN: { target: "SELESAI", label: "Tandai Selesai (Siap Diambil)" },
  BATAL: { target: "PENGEMBALIAN", label: "Selesai Rakit Ulang (Siap Diambil)" },
};
const manualActions: Action[] = [
  { target: "DISETUJUI", label: "Catat setuju", notes: "Customer menyetujui harga melalui WhatsApp." },
  { target: "BATAL", label: "Catat batal", notes: "Customer membatalkan servis melalui WhatsApp." },
];
const actors: Record<string, string> = { ADMIN: "Admin", TECHNICIAN: "Teknisi", CUSTOMER: "Pelanggan", SYSTEM: "Sistem" };
const pickupDate = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" });
const dialogClass = "m-auto w-[calc(100%-2rem)] rounded-2xl border border-border bg-card p-4 text-foreground backdrop:bg-[#081c16]/75 sm:p-5";
const dangerButton = "bg-rose-700 text-white hover:bg-rose-800";
const factLabel = "mb-1 text-xs font-semibold text-muted-foreground";
const factValue = "whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]";

function PhotoGallery({ photos }: { photos: OrderDetail["order_photos"] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<{ url: string; alt: string }>();
  return <section className={`${workspaceCard} grid gap-4`} aria-labelledby="detail-photos-heading">
    <WorkspaceSectionHeading id="detail-photos-heading" icon="image">Foto kondisi awal</WorkspaceSectionHeading>
    {photos.length ? <ul className="grid grid-cols-3 gap-2 sm:gap-3">
      {photos.map((photo, index) => {
        const alt = `Foto kondisi awal ${index + 1}`;
        return <li key={photo.id}><button type="button" className="block aspect-square w-full overflow-hidden rounded-xl border border-border bg-background hover:border-primary" aria-label={`Perbesar ${alt.toLowerCase()}`} onClick={() => {
          setSelected({ url: photo.photo_url, alt });
          dialog.current?.showModal();
        }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Preserves support for existing photo URLs from multiple hosts. */}
          <img className="size-full object-cover" src={photo.photo_url} alt={alt} loading="lazy" />
        </button></li>;
      })}
    </ul> : <p className="text-sm text-muted-foreground">Belum ada foto kondisi awal.</p>}
    <dialog ref={dialog} className={`${dialogClass} max-h-[90dvh] max-w-3xl`} aria-label="Foto kondisi awal">
      <form method="dialog" className="mb-3 flex justify-end">
        <Button className={secondaryButton} aria-label="Tutup foto"><Icon name="x" className="size-4" />Tutup</Button>
      </form>
      {selected && (
        // eslint-disable-next-line @next/next/no-img-element -- Uses the same stored URL as the thumbnail.
        <img className="max-h-[72dvh] w-full rounded-xl bg-background object-contain" src={selected.url} alt={selected.alt} />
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
  const confirmDialog = useRef<HTMLDialogElement>(null);
  const order = result?.data;
  const admin = role === "admin";
  const locked = submitting || result?.revision !== revision;
  const technicianAction = order && !admin ? technicianActions[order.status] : undefined;
  const showQuote = !admin && order?.status === "PENGECEKAN";
  const showManual = admin && order?.status === "PEMBAHASAN_HARGA";
  const showCashier = admin && order && (order.status === "SELESAI" || order.status === "PENGEMBALIAN");
  const showAction = technicianAction || showQuote || showManual || showCashier;

  useEffect(() => {
    const dialog = confirmDialog.current;
    if (confirm && dialog && !dialog.open) dialog.showModal();
  }, [confirm]);

  async function submitMutation(endpoint: "status" | "quote" | "payments", body: unknown) {
    if (locked) return;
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

  return <div className="mx-auto max-w-5xl">
    <Link className={backLink} href={`/${role}`}><Icon name="arrow-left" className="size-4" />Kembali ke antrean</Link>
    {!result && <p className={`${workspaceCard} flex items-center gap-2 text-sm text-muted-foreground`} role="status">
      <Icon name="loader" className="size-4 motion-safe:animate-spin" />Memuat tiket…
    </p>}
    {result?.error && <div className={`${workspaceCard} grid justify-items-start gap-3`}>
      <p className="text-sm text-rose-900" role="alert">{result.error}</p>
      <Button className={secondaryButton} onClick={() => setRefresh((last) => last + 1)}>Muat ulang</Button>
    </div>}
    {order && <>
      <header className="mb-4 rounded-2xl bg-primary p-4 text-primary-foreground sm:p-6">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-white/10 px-2.5 py-1.5 font-mono text-xs font-bold text-[#e2ebe1]">{order.ticket_code}</span>
          <StatusBadge status={order.status} />
          {admin && order.payment_status === "PAID" && <span className="rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-primary">Lunas</span>}
        </div>
        <h1 className="text-2xl font-bold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-4xl">{order.device_name}</h1>
        <p className="mt-2 text-sm text-[#e2ebe1] [overflow-wrap:anywhere]">
          {order.customer?.name ?? "Pelanggan"}{admin && order.customer?.phone_wa ? ` · ${order.customer.phone_wa}` : ""}
        </p>
      </header>
      {error && <p className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-900" role="alert">
        <Icon name="alert-circle" className="mt-0.5 size-4 shrink-0" />{error}
      </p>}
      {message && <p className="mb-4 flex items-center gap-2 rounded-xl border border-[#bdceba] bg-[#e8efe5] p-3 text-sm font-medium text-primary" role="status">
        <Icon name="check-circle" className="size-4 shrink-0" />{message}
      </p>}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:items-start">
        {showAction && <div className="grid min-w-0 gap-4">
          {(technicianAction || showQuote || showManual) && <section className={`${workspaceCard} grid gap-4`} aria-labelledby="detail-action">
            <WorkspaceSectionHeading id="detail-action" icon={showManual ? "phone" : "wrench"}>
              {showQuote ? "Diagnosa & estimasi" : showManual ? "Konfirmasi lewat WhatsApp" : "Tindakan berikutnya"}
            </WorkspaceSectionHeading>
            {technicianAction && <Button type="button" className="w-full py-3" disabled={locked} onClick={() => act(technicianAction)}>
              {technicianAction.label}<Icon name="arrow-right" className="size-4 shrink-0" />
            </Button>}
            {showQuote && <form onSubmit={submitQuote} className="grid gap-3">
              <label className="grid gap-1.5 text-sm font-semibold">Diagnosa kerusakan<textarea className={workspaceField} name="diagnosis" rows={3} required /></label>
              <label className="grid gap-1.5 text-sm font-semibold">Estimasi harga (Rp)<input className={workspaceField} name="estimatedPrice" type="number" inputMode="decimal" min="0" max="9999999999.99" step="0.01" required /></label>
              <Button type="submit" disabled={locked}>Kirim harga ke pelanggan<Icon name="arrow-right" className="size-4 shrink-0" /></Button>
            </form>}
            {showManual && <>
              <p className="text-sm text-muted-foreground">Catat jawaban pelanggan yang sudah diterima lewat chat WhatsApp.</p>
              <div className="grid grid-cols-2 gap-2">
                {manualActions.map((action) => <Button key={action.target} type="button" className={action.target === "BATAL" ? "border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100" : undefined} disabled={locked} onClick={() => setConfirm(action)}>{action.label}</Button>)}
              </div>
            </>}
          </section>}
          {showCashier && <CashierPanel order={order} locked={locked}
            onPayment={(payment) => void submitMutation("payments", payment)}
            onPickup={() => void submitMutation("status", { targetStatus: "SUDAH_DIAMBIL" })}
            onRefresh={() => setRefresh((last) => last + 1)}
          />}
        </div>}
        <div className="grid min-w-0 gap-4">
          <section className={`${workspaceCard} grid gap-4`} aria-labelledby="detail-info">
            <WorkspaceSectionHeading id="detail-info" icon="file-text">Informasi servis</WorkspaceSectionHeading>
            <dl className="grid gap-4">
              <div className="rounded-xl bg-background p-3">
                <dt className={factLabel}>Keluhan awal</dt><dd className={factValue}>{order.initial_complaint}</dd>
              </div>
              <div><dt className={factLabel}>Kelengkapan</dt><dd className={factValue}>{order.accessories || "Tidak ada"}</dd></div>
              {order.diagnosis && <>
                <div className="border-t border-border pt-3"><dt className={factLabel}>Diagnosa</dt><dd className={factValue}>{order.diagnosis}</dd></div>
                <div><dt className={factLabel}>Estimasi harga</dt><dd className={`${factValue} font-bold text-primary`}>{rupiah.format(order.estimated_price)}</dd></div>
              </>}
              {order.pickup_deadline && <div className="rounded-xl bg-[#fbf0d6] p-3">
                <dt className={`${factLabel} flex items-center gap-2`}><Icon name="calendar" className="size-5 shrink-0 text-primary" />Batas pengambilan</dt>
                <dd className={`${factValue} pl-7 font-bold`}><time dateTime={order.pickup_deadline}>{pickupDate.format(new Date(`${order.pickup_deadline}T12:00:00+07:00`))}</time></dd>
              </div>}
            </dl>
          </section>
          <PhotoGallery photos={order.order_photos.filter((photo) => photo.stage === "DROP_OFF")} />
        </div>
        <section className={`${workspaceCard} grid gap-4 ${showAction ? "lg:col-span-2" : ""}`} aria-labelledby="detail-history">
          <WorkspaceSectionHeading id="detail-history" icon="history">Riwayat status</WorkspaceSectionHeading>
          {order.status_logs.length ? <ol className="ml-2 border-l-2 border-[#d4e2d2] pl-4">
            {order.status_logs.slice().reverse().map((entry, index) => <li key={entry.id} className="relative grid gap-0.5 pb-4 text-sm last:pb-0">
              <span className={`absolute -left-[1.43rem] top-1 size-3 rounded-full border-2 border-card ${index === 0 ? "bg-primary" : "bg-[#89a881]"}`} aria-hidden="true" />
              <strong className="text-foreground" aria-current={index === 0 ? "step" : undefined}>{statusLabel[entry.status]}</strong>
              <small className="text-xs leading-relaxed text-muted-foreground"><time dateTime={entry.created_at}>{dateTime(entry.created_at)}</time> · {actors[entry.actor_type] ?? entry.actor_type}</small>
              {entry.notes && <p className="mt-1 text-muted-foreground [overflow-wrap:anywhere]">{entry.notes}</p>}
            </li>)}
          </ol> : <p className="text-sm text-muted-foreground">Belum ada catatan status.</p>}
        </section>
      </div>
      <dialog ref={confirmDialog} className={`${dialogClass} max-w-sm`} aria-labelledby="confirm-decision-heading" onClose={() => setConfirm(undefined)}>
        <h2 id="confirm-decision-heading" className="text-lg font-bold">{confirm?.target === "BATAL" ? "Catat pembatalan servis?" : "Catat persetujuan servis?"}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Konfirmasi pelanggan akan disimpan pada tiket <strong>{order.ticket_code}</strong>.</p>
        <form className="mt-5 grid grid-cols-2 gap-2" onSubmit={(event) => {
          event.preventDefault();
          if (!confirm || locked || !showManual) return;
          confirmDialog.current?.close();
          act(confirm);
        }}>
          <Button type="button" className={secondaryButton} onClick={() => confirmDialog.current?.close()}>Kembali</Button>
          <Button type="submit" className={confirm?.target === "BATAL" ? dangerButton : undefined} disabled={locked || !showManual}>Simpan</Button>
        </form>
      </dialog>
    </>}
  </div>;
}
