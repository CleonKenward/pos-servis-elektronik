"use client";

import { useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { compressImage } from "@/lib/media/compressImage";
import { dateTime, rupiah } from "@/lib/orders/staff-ui";
import type { OrderStatus, PaymentStatus } from "@/lib/orders/state-machine";
import type { QrisQuote } from "@/lib/payments/provider";
import { TrackingShell } from "./tracking-shell";

export type TrackedOrder = {
  ticket_code: string;
  device_name: string;
  initial_complaint: string;
  accessories: string | null;
  diagnosis: string | null;
  estimated_price: number;
  status: OrderStatus;
  payment_status: PaymentStatus;
  pickup_deadline: string | null;
  photos: { photo_url: string; stage: string }[];
  timeline: { status: OrderStatus; created_at: string }[];
  qris: (QrisQuote & { proof_pending: boolean }) | null;
};

type Decision = "APPROVE" | "CANCEL";
const actions = {
  APPROVE: { label: "Setuju Servis", success: "Persetujuan servis berhasil dicatat." },
  CANCEL: { label: "Batalkan", success: "Pembatalan servis berhasil dicatat." },
} as const;

const statusDetails: Record<OrderStatus, { label: string; message: string }> = {
  BELUM_DIKERJAKAN: { label: "Barang diterima", message: "Unit Anda sudah diterima dan menunggu giliran untuk diperiksa." },
  PENGECEKAN: { label: "Sedang diperiksa", message: "Teknisi sedang memeriksa unit dan menyiapkan estimasi biaya." },
  PEMBAHASAN_HARGA: { label: "Menunggu persetujuan", message: "Tinjau hasil pemeriksaan dan estimasi biaya sebelum servis dimulai." },
  DISETUJUI: { label: "Servis disetujui", message: "Persetujuan Anda sudah diterima. Unit sedang menunggu giliran pengerjaan." },
  DALAM_PENGERJAAN: { label: "Sedang diservis", message: "Teknisi sedang memperbaiki unit Anda." },
  SELESAI: { label: "Servis selesai", message: "Unit sudah siap diambil di toko." },
  BATAL: { label: "Servis dibatalkan", message: "Teknisi akan merakit kembali unit sebelum barang bisa diambil." },
  PENGEMBALIAN: { label: "Siap dikembalikan", message: "Unit sudah siap diambil kembali di toko." },
  SUDAH_DIAMBIL: { label: "Barang sudah diambil", message: "Pengambilan unit sudah dicatat oleh toko." },
  KEDALUWARSA: { label: "Lewat batas pengambilan", message: "Hubungi toko untuk menanyakan ketersediaan unit." },
};
const pickupDate = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" });
const panel = "min-w-0 rounded-3xl border border-border bg-card p-4 sm:p-6";
const secondaryButton = "border border-border bg-card text-foreground hover:bg-background";
const statusError = "rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900";

function SectionHeading({ id, icon, children }: {
  id: string;
  icon: IconName;
  children: string;
}) {
  return (
    <h2 id={id} className="flex items-center gap-2.5 text-lg font-bold tracking-tight sm:text-xl">
      <Icon name={icon} className="size-5 shrink-0 text-primary" />
      {children}
    </h2>
  );
}

export function TrackingView({ token, initialOrder, shopName }: {
  token: string;
  initialOrder: TrackedOrder;
  shopName: string;
}) {
  const [order, setOrder] = useState(initialOrder);
  const [decision, setDecision] = useState<Decision>("APPROVE");
  const [photoIndex, setPhotoIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [proofSelected, setProofSelected] = useState(false);
  const [proofError, setProofError] = useState("");
  const confirmation = useRef<HTMLDialogElement>(null);
  const lightbox = useRef<HTMLDialogElement>(null);
  const endpoint = `/api/track/${encodeURIComponent(token)}`;
  const photos = order.photos.filter((photo) => photo.stage === "DROP_OFF");
  const selectedPhoto = photoIndex === null ? null : photos[photoIndex];
  const { status, qris } = order;
  const currentStatus = statusDetails[status];
  const showQuote = status === "PEMBAHASAN_HARGA";
  const showPickup = status === "SELESAI" || status === "PENGEMBALIAN" || status === "KEDALUWARSA";
  const working = busy || refreshing || uploading;

  function openConfirmation(choice: Decision) {
    flushSync(() => setDecision(choice));
    confirmation.current?.showModal();
  }

  async function refreshOrder() {
    setRefreshing(true);
    setRefreshFailed(false);
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      if (!response.ok) throw new Error();
      const { data }: { data: TrackedOrder } = await response.json();
      setOrder(data);
    } catch {
      setRefreshFailed(true);
    } finally {
      setRefreshing(false);
    }
  }

  async function confirm() {
    if (working || locked || !showQuote) return;
    confirmation.current?.close();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${endpoint}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      if (response.ok || response.status === 409) {
        setLocked(true);
        await refreshOrder();
        setNotice(response.ok ? actions[decision].success : "Status tiket sudah berubah. Tindakan ini tidak diterapkan.");
      } else {
        const body = await response.json().catch(() => null);
        setError(body?.error?.message || "Konfirmasi gagal. Coba lagi.");
      }
    } catch {
      setError("Koneksi terputus saat mengirim konfirmasi. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  async function submitProof(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working || !qris || qris.proof_pending) return;
    const file = new FormData(event.currentTarget).get("proof");
    if (!(file instanceof File) || !file.size) {
      setProofError("Pilih file gambar bukti pembayaran.");
      return;
    }
    setUploading(true);
    setProofError("");
    try {
      const compressed = await compressImage(file);
      const response = await fetch(`${endpoint}/qris-proof`, {
        method: "POST", headers: { "Content-Type": compressed.type }, body: compressed,
      });
      if (response.ok) {
        setOrder((last) => last.qris ? { ...last, qris: { ...last.qris, proof_pending: true } } : last);
        setProofSelected(false);
      } else {
        const body = await response.json().catch(() => null);
        setProofError(body?.error?.message || "Bukti pembayaran gagal dikirim. Coba lagi.");
      }
      if (response.ok || response.status === 409) await refreshOrder();
    } catch (error) {
      setProofError(error instanceof Error ? error.message : "Bukti pembayaran gagal dikirim. Coba lagi.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <TrackingShell
      shopName={shopName}
      action={
        <Button
          type="button"
          className="shrink-0 border border-white/30 bg-white/[0.08] px-3 text-primary-foreground hover:bg-white/20 focus-visible:outline-accent"
          aria-label="Perbarui status servis"
          disabled={working}
          onClick={() => void refreshOrder()}
        >
          <Icon name={refreshing ? "loader" : "refresh"} className={refreshing ? "size-4 motion-safe:animate-spin" : "size-4"} />
          <span>Perbarui</span>
        </Button>
      }
    >
      <header className="relative isolate grid min-w-0 gap-5 overflow-hidden rounded-3xl bg-primary p-5 text-primary-foreground sm:gap-6 sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 -z-10 size-64 rounded-full border-[30px] border-white/[0.06] sm:-right-8 sm:-top-32 sm:size-96 sm:border-[48px]" />
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <Icon name="file-text" className="size-4 shrink-0 text-white/70" />
          <span className="break-all font-mono text-xs font-semibold tracking-wider text-white/90">{order.ticket_code}</span>
        </div>
        <div>
          <h1 className="break-words text-3xl font-bold leading-tight tracking-tight sm:text-5xl">{order.device_name}</h1>
          <div className="mt-4 flex flex-wrap items-start gap-2">
            <span className={showQuote
              ? "inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1.5 text-xs font-bold text-accent-foreground"
              : "inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold text-white"}>
              <span className={showQuote ? "size-1.5 shrink-0 rounded-full bg-current" : "size-1.5 shrink-0 rounded-full bg-accent"} aria-hidden="true" />
              {currentStatus.label}
            </span>
            {order.payment_status === "PAID" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e4efe2] px-3 py-1.5 text-xs font-bold text-[#0c3b2e]">
                <Icon name="check" className="size-3.5" /> LUNAS
              </span>
            )}
          </div>
        </div>
        <p className="max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">{currentStatus.message}</p>
      </header>

      <div role="status" className={busy || refreshing || notice ? "rounded-2xl border border-[#c8d8c5] bg-[#eaf2e7] px-4 py-3 text-sm font-medium text-[#173d2d]" : "sr-only"}>
        {busy ? "Memproses konfirmasi…" : refreshing ? "Memuat status terbaru…" : notice}
      </div>
      {error && <p className={statusError} role="alert">{error}</p>}
      {refreshFailed && (
        <div className={panel + " flex flex-wrap items-center justify-between gap-3"}>
          <p className="text-sm text-muted-foreground" role="alert">Status terbaru belum bisa dimuat.</p>
          <Button className={secondaryButton} type="button" disabled={working} onClick={() => void refreshOrder()}>Coba lagi</Button>
        </div>
      )}
      {!qris && proofError && <p className={statusError} role="alert">{proofError}</p>}

      <div className="grid min-w-0 content-start items-start gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-5">
        <div className="grid min-w-0 gap-4 sm:gap-5">
          {showQuote && (
            <section className={panel + " grid gap-4"} aria-labelledby="quote-heading">
              <SectionHeading id="quote-heading" icon="wallet">Penawaran servis</SectionHeading>
              <dl className="grid gap-4">
                <div className="rounded-2xl bg-[#f8efd8] px-4 py-3 text-[#2e2b1b]">
                  <dt className="text-sm font-medium">Estimasi biaya</dt>
                  <dd className="mt-1 break-words text-3xl font-bold tabular-nums tracking-tight">{rupiah.format(order.estimated_price)}</dd>
                </div>
                <div>
                  <dt className="text-sm font-semibold">Hasil pemeriksaan</dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{order.diagnosis || "Hasil pemeriksaan belum tersedia."}</dd>
                </div>
              </dl>
              {!locked && (
                <div className="grid gap-2 pt-1 min-[380px]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                  <Button
                    type="button"
                    disabled={working}
                    className="min-h-12 gap-2"
                    onClick={() => openConfirmation("APPROVE")}
                  >
                    <Icon name="check" className="size-4 shrink-0" />
                    {actions.APPROVE.label}
                  </Button>
                  <Button
                    type="button"
                    disabled={working}
                    className="min-h-12 border border-red-200 bg-card text-red-800 hover:bg-red-50"
                    onClick={() => openConfirmation("CANCEL")}
                  >
                    {actions.CANCEL.label}
                  </Button>
                </div>
              )}
            </section>
          )}

          {showPickup && (
            <section className={panel + " grid gap-4"} aria-labelledby="pickup-heading">
              <SectionHeading id="pickup-heading" icon="calendar">Pengambilan barang</SectionHeading>
              <dl className="grid gap-3 rounded-2xl bg-background p-4 text-sm">
                {status === "SELESAI" && (
                  <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                    <dt className="text-muted-foreground">Tagihan servis</dt>
                    <dd className="font-bold tabular-nums">{rupiah.format(qris?.amount ?? order.estimated_price)}</dd>
                  </div>
                )}
                <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                  <dt className="text-muted-foreground">Batas pengambilan</dt>
                  <dd className={status === "KEDALUWARSA" ? "font-bold text-red-800" : "font-bold"}>
                    {order.pickup_deadline
                      ? <time dateTime={order.pickup_deadline}>{pickupDate.format(new Date(order.pickup_deadline))}</time>
                      : "Belum tercatat"}
                  </dd>
                </div>
              </dl>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {status !== "KEDALUWARSA" && "Tunjukkan kode tiket saat mengambil barang di toko. "}
                Barang disimpan selama 5 hari kerja sejak siap diambil. Hari Minggu tidak dihitung. Setelah tenggat, tiket dinyatakan kedaluwarsa.
              </p>
            </section>
          )}

          {qris && (
            <section className={panel + " grid gap-4"} aria-labelledby="qris-heading">
              <SectionHeading id="qris-heading" icon="qr-code">Bayar via QRIS</SectionHeading>
              {qris.proof_pending ? (
                <>
                  {proofError && <p className={statusError} role="alert">{proofError}</p>}
                  <div className="flex items-start gap-3 rounded-2xl bg-[#f8efd8] p-4 text-sm text-[#573d16]" role="status">
                    <Icon name="clock" className="mt-0.5 size-5 shrink-0" />
                    <div>
                      <p className="font-bold">Menunggu verifikasi kasir</p>
                      <p className="mt-1 leading-relaxed">Bukti pembayaran sudah diterima toko.</p>
                    </div>
                  </div>
                  <Button type="button" className={secondaryButton} disabled={working} onClick={() => {
                    setProofError("");
                    void refreshOrder();
                  }}>Perbarui status pembayaran</Button>
                </>
              ) : (
                <>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Bayar <strong className="text-foreground">{rupiah.format(qris.amount)}</strong> sesuai tagihan, lalu unggah bukti pembayaran.
                  </p>
                  <div className="grid justify-items-center gap-3 rounded-2xl border border-border bg-background p-4">
                    {/* eslint-disable-next-line @next/next/no-img-element -- Toko dapat mengatur URL gambar QRIS eksternal. */}
                    <img src={qris.image_url} width={240} height={240} alt="Kode QRIS toko" className="h-auto w-60 max-w-full rounded-lg bg-white" />
                    <a
                      href={qris.image_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-center text-sm font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
                      aria-label="Buka gambar QRIS di tab baru"
                    >
                      <Icon name="external-link" className="size-4 shrink-0" />
                      Buka gambar QRIS
                    </a>
                    <p className="max-w-xs text-center text-xs leading-relaxed text-muted-foreground">Jika membayar dari HP ini, simpan gambar QRIS dan pilih dari galeri lewat aplikasi pembayaran yang mendukungnya.</p>
                  </div>
                  <form className="grid gap-3" onSubmit={submitProof} aria-busy={uploading}>
                    <label className="grid min-w-0 gap-2 text-sm font-semibold">
                      Bukti pembayaran QRIS
                      <input
                        className="min-h-12 w-full cursor-pointer rounded-xl border border-border bg-background p-1 text-sm text-muted-foreground file:mr-2 file:min-h-10 file:cursor-pointer file:rounded-lg file:border-0 file:bg-[#e5eee2] file:px-3 file:font-semibold file:text-primary disabled:cursor-not-allowed"
                        type="file"
                        name="proof"
                        accept="image/*"
                        aria-describedby="proof-hint"
                        required
                        disabled={working}
                        onChange={(event) => {
                          setProofError("");
                          setProofSelected(Boolean(event.currentTarget.files?.[0]));
                        }}
                      />
                    </label>
                    <p id="proof-hint" className="text-xs text-muted-foreground">Gunakan foto atau tangkapan layar.</p>
                    {proofError && <p className={statusError} role="alert">{proofError}</p>}
                    <Button type="submit" className="min-h-12 gap-2" disabled={working || !proofSelected}>
                      <Icon name={uploading ? "loader" : "upload"} className={uploading ? "size-4 motion-safe:animate-spin" : "size-4"} />
                      {uploading ? "Mengirim bukti…" : "Kirim bukti pembayaran"}
                    </Button>
                  </form>
                </>
              )}
            </section>
          )}

          <details className={panel + " group"}>
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl text-base font-bold [&::-webkit-details-marker]:hidden">
              <span className="flex min-w-0 items-center gap-2.5">
                <Icon name="package" className="size-5 shrink-0 text-primary" />
                Detail unit
              </span>
              <Icon name="chevron-right" className="size-4 shrink-0 text-primary transition-transform group-open:rotate-90" />
            </summary>
            <dl className="mt-3 grid gap-3 border-t border-border pt-4 text-sm">
              <div>
                <dt className="font-semibold">Keluhan awal</dt>
                <dd className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{order.initial_complaint || "Belum dicatat."}</dd>
              </div>
              {order.accessories && (
                <div>
                  <dt className="font-semibold">Kelengkapan</dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{order.accessories}</dd>
                </div>
              )}
            </dl>
          </details>
        </div>

        <div className="grid min-w-0 gap-4 sm:gap-5">
          <section className={panel + " grid gap-5"} aria-labelledby="progress-heading">
            <SectionHeading id="progress-heading" icon="history">Riwayat servis</SectionHeading>
            {order.timeline.length ? (
              <ol className="ml-2 grid border-l border-[#c9d7c7] pl-5">
                {[...order.timeline].reverse().map((entry, index) => {
                  const current = index === 0 && entry.status === order.status;
                  return (
                    <li
                      key={entry.created_at + "-" + entry.status}
                      aria-current={current ? "step" : undefined}
                      className="relative grid gap-0.5 pb-4 last:pb-0"
                    >
                      <span aria-hidden="true" className={current
                        ? "absolute -left-[1.625rem] top-1 size-3 rounded-full bg-accent ring-4 ring-[#f8efd8]"
                        : "absolute -left-[1.5625rem] top-1.5 size-2.5 rounded-full border border-sage bg-card"} />
                      <span className={current ? "text-sm font-bold text-primary" : "text-sm font-semibold"}>{statusDetails[entry.status].label}</span>
                      <time className="text-xs leading-relaxed text-muted-foreground" dateTime={entry.created_at}>{dateTime(entry.created_at)}</time>
                    </li>
                  );
                })}
              </ol>
            ) : <p className="text-sm text-muted-foreground">Belum ada riwayat servis.</p>}
          </section>

          <section className={panel + " grid gap-4"} aria-labelledby="photos-heading">
            <SectionHeading id="photos-heading" icon="image">Foto kondisi awal</SectionHeading>
            {photos.length ? (
              <ul className="grid grid-cols-3 gap-2">
                {photos.map((photo, index) => (
                  <li key={photo.photo_url + "-" + index} className="min-w-0">
                    <button
                      type="button"
                      aria-label={"Perbesar foto kondisi awal " + (index + 1)}
                      className="relative block min-h-11 w-full overflow-hidden rounded-xl border border-border bg-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      onClick={() => {
                        setPhotoIndex(index);
                        lightbox.current?.showModal();
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- Foto dikompresi sebelum diunggah. */}
                      <img src={photo.photo_url} alt={"Kondisi awal " + (index + 1)} loading="lazy" decoding="async" className="aspect-square w-full object-cover" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted-foreground">Belum ada foto kondisi awal.</p>}
          </section>
        </div>
      </div>

      <dialog ref={confirmation} className="mx-auto my-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl border border-border bg-card p-5 text-foreground backdrop:bg-black/55 sm:p-6" aria-labelledby="confirm-heading" aria-describedby="confirm-description">
        <h2 id="confirm-heading" className="text-xl font-bold tracking-tight">{decision === "APPROVE" ? "Setujui penawaran servis?" : "Batalkan servis?"}</h2>
        <p id="confirm-description" className="mt-2 text-sm leading-relaxed text-muted-foreground">{decision === "APPROVE"
          ? "Anda menyetujui estimasi biaya " + rupiah.format(order.estimated_price) + " untuk servis unit ini."
          : "Toko akan menyiapkan unit untuk dikembalikan setelah pembatalan dicatat."}</p>
        <form method="dialog" className="mt-5 grid grid-cols-2 gap-2">
          <Button type="submit" className={secondaryButton} autoFocus>Kembali</Button>
          <Button
            type="button"
            className={decision === "CANCEL" ? "bg-red-800 text-white hover:bg-red-900" : undefined}
            onClick={() => void confirm()}
          >
            {actions[decision].label}
          </Button>
        </form>
      </dialog>

      <dialog
        ref={lightbox}
        className="mx-auto my-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl rounded-3xl bg-card p-3 text-foreground backdrop:bg-black/75"
        aria-label="Foto kondisi awal diperbesar"
        onClose={() => setPhotoIndex(null)}
      >
        <form method="dialog" className="mb-3 flex justify-end">
          <Button className={secondaryButton + " gap-2 px-3"} type="submit" autoFocus>
            <Icon name="x" className="size-4 shrink-0" /> Tutup foto
          </Button>
        </form>
        {selectedPhoto && photoIndex !== null && (
          // eslint-disable-next-line @next/next/no-img-element -- Pratinjau memakai foto yang sudah diunggah.
          <img src={selectedPhoto.photo_url} alt={"Kondisi awal " + (photoIndex + 1)} className="max-h-[73dvh] w-full rounded-xl object-contain" />
        )}
      </dialog>
    </TrackingShell>
  );
}
