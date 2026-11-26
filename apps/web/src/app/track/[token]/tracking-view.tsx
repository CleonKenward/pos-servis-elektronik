"use client";

import { useRef, useState, type FormEvent } from "react";
import { compressImage } from "@/lib/media/compressImage";
import { dateTime, rupiah, statusLabel } from "@/lib/orders/staff-ui";
import type { OrderStatus, PaymentStatus } from "@/lib/orders/state-machine";
import type { QrisQuote } from "@/lib/payments/provider";

export type TrackedOrder = {
  ticket_code: string;
  device_name: string;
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
  APPROVE: { label: "Setuju Servis", tone: "approve", success: "Persetujuan servis berhasil dicatat." },
  CANCEL: { label: "Batalkan", tone: "cancel", success: "Pembatalan servis berhasil dicatat." },
} as const;

const pickupHeading = {
  SELESAI: "Barang siap diambil",
  PENGEMBALIAN: "Barang siap diambil kembali",
  KEDALUWARSA: "Batas pengambilan telah lewat",
};
const pickupDate = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" });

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
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [proofError, setProofError] = useState("");
  const confirmation = useRef<HTMLDialogElement>(null);
  const lightbox = useRef<HTMLDialogElement>(null);
  const endpoint = `/api/track/${encodeURIComponent(token)}`;
  const photos = order.photos.filter((photo) => photo.stage === "DROP_OFF");
  const selectedPhoto = photoIndex === null ? null : photos[photoIndex];
  const { status } = order;
  const showQuote = status === "PEMBAHASAN_HARGA";
  const showPickup = status === "SELESAI" || status === "PENGEMBALIAN" || status === "KEDALUWARSA";

  async function refreshOrder() {
    try {
      setRefreshFailed(false);
      const response = await fetch(endpoint, { cache: "no-store" });
      if (!response.ok) throw new Error();
      const { data }: { data: TrackedOrder } = await response.json();
      setOrder(data);
    } catch {
      setRefreshFailed(true);
    }
  }

  async function confirm() {
    if (busy || locked || !showQuote) return;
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
    if (uploading || !order.qris || order.qris.proof_pending) return;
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
    <main className="tracking-shell">
      <header className="tracking-header">
        <p className="font-semibold text-emerald-100">{shopName}</p>
        <p className="mt-5 font-mono text-sm text-emerald-100">{order.ticket_code}</p>
        <h1 className="my-2 text-3xl leading-tight">{order.device_name}</h1>
        <span className="order-status" data-status={order.status}>{statusLabel[order.status]}</span>
        {order.payment_status === "PAID" && <span className="ml-2 rounded-full bg-white px-3 py-1 text-xs font-bold text-emerald-900">LUNAS</span>}
      </header>

      <div role="status" className={!busy && !notice ? "sr-only" : undefined}>
        {busy && <p className="staff-success">Memproses konfirmasi…</p>}
        {!busy && notice && <p className="staff-success">{notice}</p>}
      </div>
      {error && <p className="staff-error" role="alert">{error}</p>}
      {refreshFailed && (
        <div className="tracking-card">
          <p role="alert">Status terbaru belum bisa dimuat.</p>
          <button className="staff-button secondary mt-2" type="button" disabled={busy} onClick={() => void refreshOrder()}>Coba Muat Lagi</button>
        </div>
      )}

      {showQuote && (
        <section className="tracking-card" aria-labelledby="quote-heading">
          <h2 id="quote-heading">Penawaran servis</h2>
          <dl className="detail-facts">
            <div><dt>Diagnosa</dt><dd>{order.diagnosis || "Diagnosa belum tersedia."}</dd></div>
            <div><dt>Estimasi biaya</dt><dd className="text-2xl font-bold">{rupiah.format(order.estimated_price)}</dd></div>
          </dl>
          {!locked && (
            <div className="tracking-actions">
              {(Object.keys(actions) as Decision[]).map((choice) => (
                <button key={choice} type="button" className={`staff-button tracking-${actions[choice].tone}`} disabled={busy} onClick={() => {
                  setDecision(choice);
                  confirmation.current?.showModal();
                }}>{actions[choice].label}</button>
              ))}
            </div>
          )}
        </section>
      )}

      {showPickup && (
        <section className="tracking-card tracking-pickup" data-expired={order.status === "KEDALUWARSA"} aria-labelledby="pickup-heading">
          <h2 id="pickup-heading">{pickupHeading[status]}</h2>
          {order.status === "SELESAI" && (
            <p>Tagihan servis <strong>{rupiah.format(order.qris?.amount ?? order.estimated_price)}</strong></p>
          )}
          <p>Batas pengambilan <strong>{order.pickup_deadline
            ? <time dateTime={order.pickup_deadline}>{pickupDate.format(new Date(order.pickup_deadline))}</time>
            : "belum tercatat"}</strong></p>
          <p className="text-sm">Barang disimpan selama 5 hari kerja sejak siap diambil. Hari Minggu tidak dihitung. Setelah tenggat, tiket dinyatakan kedaluwarsa.</p>
          <p className="text-sm">{order.status === "KEDALUWARSA" ? "Hubungi toko untuk menanyakan ketersediaan barang." : "Tunjukkan kode tiket saat mengambil barang di toko."}</p>
        </section>
      )}

      {order.qris && (
        <section className="tracking-card" aria-labelledby="qris-heading">
          <h2 id="qris-heading">Bayar via QRIS</h2>
          {proofError && <p className="staff-error" role="alert">{proofError}</p>}
          {order.qris.proof_pending ? (
            <>
              <p className="staff-success" role="status">Menunggu Verifikasi Kasir</p>
              <button type="button" className="staff-button secondary justify-self-start" onClick={() => {
                setProofError("");
                void refreshOrder();
              }}>Perbarui Status Pembayaran</button>
            </>
          ) : (
            <>
              <p>Bayar tepat <strong>{rupiah.format(order.qris.amount)}</strong>, lalu kirim foto atau tangkapan layar bukti pembayaran.</p>
              {/* eslint-disable-next-line @next/next/no-img-element -- The shop can configure an external QRIS image. */}
              <img className="h-auto w-56 max-w-full rounded-lg border border-slate-200" src={order.qris.image_url} width={224} height={224} alt="Kode QRIS toko" />
              <form className="intake-section" onSubmit={submitProof}>
                <label>Bukti pembayaran QRIS
                  <input className="py-2" type="file" name="proof" accept="image/*" required disabled={uploading} />
                </label>
                <button type="submit" className="staff-button primary justify-self-start" disabled={uploading}>
                  {uploading ? "Mengirim bukti…" : "Kirim Bukti Pembayaran"}
                </button>
              </form>
            </>
          )}
        </section>
      )}

      <section className="tracking-card" aria-labelledby="progress-heading">
        <h2 id="progress-heading">Progres servis</h2>
        {order.timeline.length ? (
          <ol className="timeline">
            {order.timeline.map((entry, index) => (
              <li key={index} aria-current={index === order.timeline.length - 1 && entry.status === order.status ? "step" : undefined}>
                <span className="font-semibold">{statusLabel[entry.status]}</span>
                <time className="text-slate-600" dateTime={entry.created_at}>{dateTime(entry.created_at)}</time>
              </li>
            ))}
          </ol>
        ) : <p>Belum ada riwayat progres.</p>}
      </section>

      <section className="tracking-card" aria-labelledby="photos-heading">
        <h2 id="photos-heading">Foto kondisi awal</h2>
        {photos.length ? (
          <ul className="detail-photos">
            {photos.map((photo, index) => (
              <li key={index}>
                <button type="button" aria-label={`Perbesar foto kondisi awal ${index + 1}`} onClick={() => {
                  setPhotoIndex(index);
                  lightbox.current?.showModal();
                }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- Photos are already compressed on upload. */}
                  <img src={photo.photo_url} alt={`Kondisi awal ${index + 1}`} loading="lazy" decoding="async" />
                </button>
              </li>
            ))}
          </ul>
        ) : <p>Belum ada foto kondisi awal.</p>}
      </section>

      <dialog ref={confirmation} className="tracking-modal" aria-labelledby="confirm-heading" aria-describedby="confirm-description">
        <h2 id="confirm-heading" className="text-lg font-bold">{decision === "APPROVE" ? "Setujui penawaran servis?" : "Batalkan servis?"}</h2>
        <p id="confirm-description" className="my-3 text-sm text-slate-700">{decision === "APPROVE"
          ? `Anda menyetujui estimasi biaya ${rupiah.format(order.estimated_price)} untuk servis unit ini.`
          : "Toko akan menyiapkan unit untuk dikembalikan setelah pembatalan dicatat."}</p>
        <form method="dialog" className="tracking-actions">
          <button type="submit" className="staff-button secondary" autoFocus>Kembali</button>
          <button type="button" className={`staff-button tracking-${actions[decision].tone}`} onClick={() => void confirm()}>{actions[decision].label}</button>
        </form>
      </dialog>
      <dialog ref={lightbox} className="photo-dialog" aria-label="Foto kondisi awal diperbesar" onClose={() => setPhotoIndex(null)}>
        <form method="dialog"><button type="submit" className="staff-button secondary">Tutup Foto</button></form>
        {selectedPhoto && photoIndex !== null && (
          // eslint-disable-next-line @next/next/no-img-element -- The lightbox uses the uploaded original.
          <img src={selectedPhoto.photo_url} alt={`Kondisi awal ${photoIndex + 1}`} loading="lazy" />
        )}
      </dialog>
    </main>
  );
}
