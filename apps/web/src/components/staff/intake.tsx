"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { compressImage } from "@/lib/media/compressImage";
import { uploadOrderPhoto } from "@/lib/media/uploadOrderPhoto";
import { sendJson, StaffApiError } from "@/lib/orders/staff-api";
import { cn } from "@/lib/utils";
import { StatusBadge } from "./queue";
import { backLink, secondaryButton, workspaceField } from "./workspace-ui";

type Photo = { file: File; originalBytes: number; preview: string };
type Reservation = { ticketCode: string; uploadTicket: string; expiresAt: number };
type Receipt = { id: number | string; ticket_code: string; device_name: string; trackingUrl: string };
const kb = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
const formatKB = (bytes: number) => `${kb.format(bytes / 1000)} KB`;
const fieldLabel = "grid min-w-0 gap-1.5 text-sm font-semibold text-foreground";
const photoControl = "relative grid min-h-20 min-w-0 cursor-pointer justify-items-center gap-2 overflow-hidden rounded-2xl border px-2 py-3 text-center text-sm font-semibold transition-colors focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2 has-[:disabled]:cursor-wait has-[:disabled]:opacity-60 sm:min-h-24";
const fieldSurface = cn(workspaceField, "bg-[#faf6e9]");
const emptyIntake = { customerName: "", phoneWa: "", deviceName: "", accessories: "", initialComplaint: "" };
const suggestedAccessories = ["Charger", "Kabel", "Tas", "Remote"] as const;
const intakeParts = [
  { id: "intake-customer", shortcut: "Pelanggan", icon: "phone" },
  { id: "intake-device", shortcut: "Barang", icon: "package" },
  { id: "intake-photos", shortcut: "Foto", icon: "camera" },
] as const;

function IntakeSectionHeading({ id, icon, children }: { id: string; icon: IconName; children: string }) {
  return <div className="flex min-w-0 items-center gap-3">
    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-[#ffe39b]">
      <Icon name={icon} className="size-5" />
    </span>
    <h2 id={id} className="min-w-0 text-lg font-bold leading-tight tracking-tight text-primary">{children}</h2>
  </div>;
}

const sectionBase = "grid min-w-0 scroll-mt-[calc(5.5rem+env(safe-area-inset-top))] gap-4 rounded-3xl border p-4 sm:p-6";

export function OrderIntake() {
  const [draft, setDraft] = useState(emptyIntake);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [compressing, setCompressing] = useState(false);
  const [step, setStep] = useState("");
  const [error, setError] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [receipt, setReceipt] = useState<Receipt>();
  const [copyStatus, setCopyStatus] = useState("");
  const link = useRef<HTMLInputElement>(null);
  const photoSection = useRef<HTMLElement>(null);
  const reservation = useRef<Reservation>(null);
  const timestamp = useRef(0);
  const previews = useRef(new Set<string>());
  const active = useRef(false);
  const processing = useRef(false);
  const completed = [
    Boolean(draft.customerName.trim() && draft.phoneWa.trim()),
    Boolean(draft.deviceName.trim() && draft.initialComplaint.trim()),
    photos.length > 0,
  ];
  const completedCount = completed.filter(Boolean).length;
  const accessoryItems = draft.accessories.split(",").map((item) => item.trim()).filter(Boolean);

  function changeField(name: keyof typeof emptyIntake, value: string) {
    setDraft((current) => ({ ...current, [name]: value }));
  }

  function hasAccessory(suggestion: string) {
    return accessoryItems.some((item) => item.toLowerCase() === suggestion.toLowerCase());
  }

  function toggleAccessory(suggestion: string) {
    const next = hasAccessory(suggestion)
      ? accessoryItems.filter((item) => item.toLowerCase() !== suggestion.toLowerCase())
      : [...accessoryItems, suggestion];
    changeField("accessories", next.join(", "));
  }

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
    if (!files.length || processing.current) return;
    if (photos.length + files.length > 3) {
      setPhotoError(`Tersedia ${3 - photos.length} slot foto. Kurangi jumlah foto yang dipilih.`);
      return;
    }
    setPhotoError("");
    processing.current = true;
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
      setPhotoError("Salah satu foto gagal dikompres di bawah 300 KB. Ambil ulang atau pilih foto lain.");
    } finally {
      processing.current = false;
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
    if (processing.current) return;
    if (!photos.length) {
      setPhotoError("Tambahkan minimal satu foto kondisi awal sebelum menyimpan tiket.");
      photoSection.current?.scrollIntoView({ block: "start" });
      photoSection.current?.focus({ preventScroll: true });
      return;
    }
    const form = new FormData(event.currentTarget);
    processing.current = true;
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
      processing.current = false;
      setStep("");
    }
  }

  async function copyTrackingLink() {
    if (!receipt) return;
    try {
      await navigator.clipboard.writeText(receipt.trackingUrl);
      setCopyStatus("Link tersalin.");
    } catch {
      link.current?.focus();
      link.current?.select();
      setCopyStatus("Link dipilih. Gunakan menu Salin di perangkat.");
    }
  }

  function startNewIntake() {
    reservation.current = null;
    timestamp.current = 0;
    setCopyStatus("");
    setDraft(emptyIntake);
    setPhotoError("");
    setReceipt(undefined);
  }

  return <div className="mx-auto max-w-4xl">
    <Link className={`${backLink} -ml-2 px-2`} href="/admin"><Icon name="arrow-left" className="size-4" />Antrean servis</Link>
    {receipt ? <>
      <header className="mb-4 rounded-3xl bg-primary bg-[radial-gradient(ellipse_at_top_right,_#417258,_transparent_65%)] p-5 text-primary-foreground sm:p-7">
        <Icon name="check-circle" className="mb-3 size-8 text-accent" />
        <h1 className="text-3xl font-bold leading-tight tracking-tight">Tiket tersimpan</h1>
        <p className="mt-1.5 text-sm text-[#e2ebe1]" role="status">Barang sudah masuk antrean servis.</p>
      </header>
      <section className={`${sectionBase} border-[#a3baa5] bg-[#dce9d9]`}>
        <div className="grid justify-items-start gap-2 overflow-hidden">
          <span className="font-mono text-xs font-bold tracking-wide text-primary">{receipt.ticket_code}</span>
          <h2 className="text-xl font-bold [overflow-wrap:anywhere]">{receipt.device_name}</h2>
          <StatusBadge status="BELUM_DIKERJAKAN" />
        </div>
        <label className={fieldLabel}>Link tracking
          <input className={fieldSurface} ref={link} readOnly value={receipt.trackingUrl} onFocus={(event) => event.currentTarget.select()} />
        </label>
        <div className="grid gap-2 sm:flex sm:flex-wrap">
          <Button type="button" className="bg-accent text-primary hover:bg-[#ffd05b]" onClick={() => void copyTrackingLink()}>
            <Icon name="copy" className="size-4" />Salin link tracking
          </Button>
          <Link className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${secondaryButton}`} href={`/admin/orders/${receipt.id}`}>
            Buka detail tiket<Icon name="chevron-right" className="size-4" />
          </Link>
          <Button type="button" className={secondaryButton} onClick={startNewIntake}>Terima barang lain</Button>
        </div>
        <span className="text-sm text-muted-foreground empty:hidden" role="status">{copyStatus}</span>
      </section>
    </> : <>
      <header className="relative isolate mb-4 overflow-hidden rounded-3xl bg-primary bg-[radial-gradient(ellipse_at_top_right,_#417258,_transparent_65%)] p-4 text-primary-foreground sm:p-7">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-16 -z-10 size-56 rounded-full border border-white/15 shadow-[0_0_0_1.4rem_#ffffff0b,0_0_0_2.8rem_#ffffff07]" />
        <div className="flex items-start gap-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent text-primary sm:size-14">
            <Icon name="inbox" className="size-6" />
          </span>
          <div className="min-w-0">
            <h1 className="text-[clamp(1.65rem,6vw,2.5rem)] font-bold leading-tight tracking-tight">Terima barang</h1>
            <p className="mt-1 max-w-md text-sm leading-relaxed text-[#e0eddd]">Catat kontak pelanggan dan foto kondisi barang.</p>
          </div>
        </div>
        <div
          role="progressbar"
          aria-label="Kelengkapan penerimaan"
          aria-valuemin={0}
          aria-valuemax={3}
          aria-valuenow={completedCount}
          aria-valuetext={`${completedCount} dari 3 bagian terisi`}
          className="mt-4 grid gap-1.5"
        >
          <span className="text-xs font-semibold text-[#e0eddd]">{completedCount} dari 3 bagian terisi</span>
          <div className="grid grid-cols-3 gap-2">
            {intakeParts.map(({ id }, index) => <span key={id} className={`h-1.5 rounded-full transition-colors motion-reduce:transition-none ${completed[index] ? "bg-accent" : "bg-white/20"}`} />)}
          </div>
        </div>
        <nav className="mt-2 grid grid-cols-3 gap-2" aria-label="Bagian formulir penerimaan">
          {intakeParts.map(({ id, shortcut, icon }, index) => <a
            key={id}
            href={`#${id}`}
            className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1 text-xs font-semibold transition-colors focus-visible:outline-accent sm:min-h-11 sm:flex-row sm:gap-2 sm:px-2 sm:text-sm ${completed[index] ? "border-[#c8dbc3] bg-[#dce9d9] text-primary hover:bg-[#edf4e9]" : "border-white/30 bg-white/10 text-primary-foreground hover:bg-white/20"}`}
          >
            <Icon name={completed[index] ? "check" : icon} className="size-4 shrink-0" />
            {shortcut}
            {completed[index] && <span className="sr-only"> terisi</span>}
          </a>)}
        </nav>
      </header>
      <form className="grid gap-4" onSubmit={submit}>
        <fieldset disabled={!!step || compressing} className="grid min-w-0 gap-4">
          <legend className="sr-only">Data penerimaan barang</legend>
          <section id="intake-customer" tabIndex={-1} className={`${sectionBase} border-[#a3baa5] bg-[#dce9d9]`} aria-labelledby="intake-customer-title">
            <IntakeSectionHeading id="intake-customer-title" icon="phone">Kontak pelanggan</IntakeSectionHeading>
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <label className={`${fieldLabel} content-start`}>Nama pelanggan
                <input className={fieldSurface} name="customerName" autoComplete="name" placeholder="Contoh Rina Saputri" required maxLength={100} value={draft.customerName} onChange={(event) => changeField("customerName", event.target.value)} />
              </label>
              <div className={fieldLabel}>
                <label htmlFor="intake-phone">Nomor WhatsApp</label>
                <input id="intake-phone" className={fieldSurface} name="phoneWa" type="tel" autoComplete="tel" required placeholder="08… atau +628…" aria-describedby="intake-phone-help" value={draft.phoneWa} onChange={(event) => changeField("phoneWa", event.target.value)} />
                <span id="intake-phone-help" className="text-xs font-normal text-[#385444]">Nomor ini menerima tautan pemantauan servis.</span>
              </div>
            </div>
          </section>
          <section id="intake-device" tabIndex={-1} className={`${sectionBase} border-[#c9b78c] bg-[#f4e7c4]`} aria-labelledby="intake-device-title">
            <IntakeSectionHeading id="intake-device-title" icon="package">Informasi barang</IntakeSectionHeading>
            <div className="grid min-w-0 items-start gap-4 sm:grid-cols-2">
              <label className={fieldLabel}>Merek / tipe alat
                <input className={fieldSurface} name="deviceName" required maxLength={150} placeholder="Contoh Laptop Asus VivoBook" value={draft.deviceName} onChange={(event) => changeField("deviceName", event.target.value)} />
              </label>
              <label className={fieldLabel}>
                <span>Kelengkapan <span className="font-normal text-muted-foreground">(opsional)</span></span>
                <input className={fieldSurface} name="accessories" placeholder="Ketik atau pilih dari daftar" value={draft.accessories} onChange={(event) => changeField("accessories", event.target.value)} />
              </label>
              <div role="group" aria-label="Pilihan cepat kelengkapan" className="-mt-2 flex min-w-0 flex-wrap gap-1.5 sm:col-start-2">
                {suggestedAccessories.map((accessory) => {
                  const selected = hasAccessory(accessory);
                  return <Button
                    key={accessory}
                    type="button"
                    aria-pressed={selected}
                    className="min-h-11 rounded-full border border-[#9e8553] bg-[#fff2ce] px-2.5 py-2 text-xs text-[#54401c] hover:bg-[#efdba3] aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90"
                    onClick={() => toggleAccessory(accessory)}
                  >
                    <Icon name={selected ? "check" : "plus"} className="size-3.5 shrink-0" />{accessory}
                  </Button>;
                })}
              </div>
            </div>
            <label className={fieldLabel}>Keluhan awal
              <textarea className={fieldSurface} name="initialComplaint" required rows={3} placeholder="Contoh Mati total saat kabel daya dipasang." value={draft.initialComplaint} onChange={(event) => changeField("initialComplaint", event.target.value)} />
            </label>
          </section>
          <section id="intake-photos" ref={photoSection} tabIndex={-1} className={`${sectionBase} border-[#a3baa5] bg-[#dcebe5]`} aria-labelledby="intake-photos-title">
            <div className="flex items-center justify-between gap-2">
              <IntakeSectionHeading id="intake-photos-title" icon="camera">Foto kondisi awal</IntakeSectionHeading>
              <span className="shrink-0 rounded-full bg-[#bdd9ca] px-2.5 py-1 text-xs font-bold tabular-nums text-primary" aria-live="polite">{photos.length}/3 foto</span>
            </div>
            <p className="text-sm leading-relaxed text-[#385444]">Tambahkan 1–3 foto yang menunjukkan kondisi barang. Ukuran tiap foto diperkecil otomatis hingga di bawah 300 KB.</p>
            {photoError && <p className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm font-medium text-rose-900" role="alert">
              <Icon name="alert-circle" className="mt-0.5 size-4 shrink-0" />{photoError}
            </p>}
            {photos.length > 0 && <ul className="grid grid-cols-3 gap-2 sm:gap-3">{photos.map((photo, index) => <li key={photo.preview} className="grid min-w-0 gap-1.5">
              <div className="relative aspect-square overflow-hidden rounded-xl bg-[#bdd9ca]">
                {/* eslint-disable-next-line @next/next/no-img-element -- Local camera previews are browser object URLs. */}
                <img className="size-full object-cover" src={photo.preview} alt={`Pratinjau foto ${index + 1}`} />
                <Button type="button" className="absolute right-0 top-0 size-11 rounded-none rounded-bl-xl bg-card/95 p-0 text-primary hover:bg-muted focus-visible:-outline-offset-2" aria-label={`Hapus foto ${index + 1}`} onClick={() => {
                  URL.revokeObjectURL(photo.preview);
                  previews.current.delete(photo.preview);
                  timestamp.current = 0;
                  setPhotoError("");
                  setPhotos((current) => current.filter((entry) => entry !== photo));
                }}><Icon name="x" className="size-4" /></Button>
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground sm:text-xs">{formatKB(photo.originalBytes)} → <strong className="font-semibold text-primary">{formatKB(photo.file.size)}</strong></p>
            </li>)}</ul>}
            {photos.length < 3 && <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3">
              <label className={`${photoControl} border-primary bg-primary text-primary-foreground hover:bg-[#205844]`}>
                <Icon name="camera" className="size-6 text-accent" />Ambil foto
                <input className="absolute inset-0 size-full min-w-0 cursor-pointer opacity-0" type="file" accept="image/*" capture="environment" onChange={addPhotos} />
              </label>
              <label className={`${photoControl} border-[#789987] bg-[#cce3d4] text-primary hover:bg-[#bdd9ca]`}>
                <Icon name="image" className="size-6" />Buka galeri
                <input className="absolute inset-0 size-full min-w-0 cursor-pointer opacity-0" type="file" accept="image/*" multiple onChange={addPhotos} />
              </label>
            </div>}
          </section>
        </fieldset>
        {error && <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-900" role="alert">{error}</p>}
        <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 rounded-t-2xl bg-background/95 py-2 sm:flex sm:justify-end md:static">
          <Button type="submit" className="min-h-12 w-full gap-2 bg-accent text-primary shadow-[0_3px_0_#b87d00] hover:bg-[#ffd05b] sm:w-auto sm:px-5" disabled={!!step || compressing}>
            <Icon name={step || compressing ? "loader" : "check"} className={`size-4 ${step || compressing ? "motion-safe:animate-spin" : ""}`} />
            {compressing ? "Mengompres foto…" : step || "Simpan tiket servis"}
          </Button>
          {(step || compressing) && <span className="sr-only" role="status">{compressing ? "Mengompres foto…" : step}</span>}
        </div>
      </form>
    </>}
  </div>;
}
