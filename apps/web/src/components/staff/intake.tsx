"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { compressImage } from "@/lib/media/compressImage";
import { uploadOrderPhoto } from "@/lib/media/uploadOrderPhoto";
import { sendJson, StaffApiError } from "@/lib/orders/staff-api";
import { StatusBadge } from "./queue";

type Photo = { file: File; originalBytes: number; preview: string };
type Reservation = { ticketCode: string; uploadTicket: string; expiresAt: number };
type Receipt = { id: number | string; ticket_code: string; device_name: string; trackingUrl: string };
const kb = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
const formatKB = (bytes: number) => `${kb.format(bytes / 1000)} KB`;

export function OrderIntake() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [compressing, setCompressing] = useState(false);
  const [step, setStep] = useState("");
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<Receipt>();
  const [copyStatus, setCopyStatus] = useState("");
  const link = useRef<HTMLInputElement>(null);
  const reservation = useRef<Reservation>(null);
  const timestamp = useRef(0);
  const previews = useRef(new Set<string>());
  const active = useRef(false);

  useEffect(() => {
    active.current = true;
    const urls = previews.current;
    return () => {
      active.current = false;
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  async function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    if (photos.length + files.length > 3) {
      setError("Maksimal tiga foto. Pilih sesuai slot yang tersedia.");
      return;
    }
    setError("");
    setCompressing(true);
    const added: Photo[] = [];
    try {
      for (const original of files) {
        const file = await compressImage(original);
        if (!active.current) return;
        const preview = URL.createObjectURL(file);
        previews.current.add(preview);
        added.push({ file, originalBytes: original.size, preview });
      }
    } catch {
      setError("Salah satu foto gagal dikompres di bawah 300 KB. Ambil ulang atau pilih foto lain.");
    } finally {
      if (active.current) {
        if (added.length) {
          timestamp.current = 0;
          setPhotos((current) => [...current, ...added]);
        }
        setCompressing(false);
      }
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!photos.length) {
      setError("Tambahkan minimal satu foto kondisi awal.");
      return;
    }
    setError("");
    setStep("Menyiapkan kode tiket…");
    try {
      if (!reservation.current || reservation.current.expiresAt <= Date.now()) {
        reservation.current = await sendJson<Reservation>("/api/orders/photo-ticket", "POST", {});
      }
      const { ticketCode, uploadTicket } = reservation.current;
      timestamp.current ||= Date.now();
      const photoUrls: string[] = [];
      for (const [index, photo] of photos.entries()) {
        setStep(`Mengunggah foto ${index + 1} dari ${photos.length}…`);
        photoUrls.push(await uploadOrderPhoto(photo.file, ticketCode, timestamp.current, index));
      }
      setStep("Menyimpan tiket…");
      const saved = await sendJson<Receipt>("/api/orders", "POST", { ...Object.fromEntries(form), uploadTicket, photoUrls });
      setReceipt(saved);
      for (const url of previews.current) URL.revokeObjectURL(url);
      previews.current.clear();
      setPhotos([]);
    } catch (err) {
      if (err instanceof StaffApiError && err.code === "INVALID_PHOTO_TICKET") reservation.current = null;
      setError(err instanceof Error ? err.message : "Tiket gagal disimpan.");
    } finally {
      setStep("");
    }
  }

  if (receipt) return <>
    <div className="staff-heading"><div><h1>Tiket tersimpan</h1><p>Barang sudah masuk antrean servis.</p></div></div>
    <section className="staff-card intake-receipt">
      <span className="ticket-code">{receipt.ticket_code}</span>
      <h2>{receipt.device_name}</h2>
      <StatusBadge status="BELUM_DIKERJAKAN" />
      <label>Link tracking<input ref={link} readOnly value={receipt.trackingUrl} onFocus={(event) => event.currentTarget.select()} /></label>
      <button type="button" className="staff-button primary" onClick={async () => {
        try {
          await navigator.clipboard.writeText(receipt.trackingUrl);
          setCopyStatus("Link tersalin.");
        } catch {
          link.current?.focus();
          link.current?.select();
          setCopyStatus("Link dipilih. Gunakan menu Salin di perangkat.");
        }
      }}>Salin link tracking</button>
      <span className="muted-text" role="status">{copyStatus}</span>
      <Link className="staff-button secondary" href={`/admin/orders/${receipt.id}`}>Buka detail tiket</Link>
    </section>
  </>;

  return <>
    <Link className="staff-back" href="/admin">‹ Antrean servis</Link>
    <div className="staff-heading"><div><h1>Terima Barang</h1><p>Catat unit, keluhan, dan kondisi saat diterima.</p></div></div>
    <form className="intake-form" onSubmit={submit}>
      <fieldset disabled={!!step || compressing} className="intake-fields">
        <section className="staff-card intake-section">
          <h2>Customer & unit</h2>
          <div className="intake-grid">
            <label>Nama customer<input name="customerName" autoComplete="name" required maxLength={100} /></label>
            <label>Nomor WhatsApp<input name="phoneWa" type="tel" autoComplete="tel" required placeholder="08… atau 628…" /></label>
          </div>
          <label>Merek / tipe alat<input name="deviceName" required maxLength={150} placeholder="Contoh: Laptop Asus VivoBook" /></label>
          <label>Keluhan awal<textarea name="initialComplaint" required rows={3} /></label>
          <label>Kelengkapan <span className="muted-text">Opsional, misalnya charger atau tas</span><input name="accessories" /></label>
        </section>
        <section className="staff-card intake-section">
          <div className="queue-caption"><h2>Foto kondisi awal</h2><span className="muted-text">{photos.length}/3 foto</span></div>
          <p className="muted-text">Tambahkan 1–3 foto. Ukuran setelah kompresi di bawah 300 KB.</p>
          {photos.length > 0 && <ul className="upload-previews">{photos.map((photo, index) => <li key={photo.preview}>
            {/* eslint-disable-next-line @next/next/no-img-element -- Local camera previews are browser object URLs. */}
            <img src={photo.preview} alt={`Pratinjau foto ${index + 1}`} />
            <small>{formatKB(photo.originalBytes)} → {formatKB(photo.file.size)}</small>
            <button type="button" className="staff-button secondary" aria-label={`Hapus foto ${index + 1}`} onClick={() => {
              URL.revokeObjectURL(photo.preview);
              previews.current.delete(photo.preview);
              timestamp.current = 0;
              setPhotos((current) => current.filter((entry) => entry !== photo));
            }}>Hapus</button>
          </li>)}</ul>}
          {photos.length < 3 && <div className="photo-controls">
            <label className="staff-button secondary file-control">Ambil foto<input type="file" accept="image/*" capture="environment" onChange={addPhotos} /></label>
            <label className="staff-button secondary file-control">Pilih dari galeri<input type="file" accept="image/*" multiple onChange={addPhotos} /></label>
          </div>}
        </section>
      </fieldset>
      {error && <p className="staff-error" role="alert">{error}</p>}
      <div className="staff-actions">
        <button type="submit" className="staff-button primary" disabled={!!step || compressing}>{compressing ? "Mengompres foto…" : step || "Simpan tiket servis"}</button>
      </div>
    </form>
  </>;
}
