"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { browserClient } from "@/lib/supabase/browser";
import { statusLabel } from "@/lib/orders/staff-ui";

const Revision = createContext(0);
export const useOrderRevision = () => useContext(Revision);
const TechnicianSound = createContext<{ muted: boolean; toggle: () => void } | null>(null);

export function TechnicianSoundToggle() {
  const sound = useContext(TechnicianSound);
  if (!sound) return null;

  return (
    <button
      type="button"
      className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-white/30 bg-white/[0.08] px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-white/20 focus-visible:outline-accent aria-pressed:border-accent/60 aria-pressed:bg-[#ffba001a] aria-pressed:text-[#ffdd83] motion-reduce:transition-none"
      aria-pressed={!sound.muted}
      onClick={sound.toggle}
    >
      <Icon name={sound.muted ? "volume-off" : "volume"} className="size-[18px]" />
      <span>Suara notifikasi</span>
    </button>
  );
}

type Notice = { id: string; ticket: string; status: "DISETUJUI" | "BATAL" };

function chime(context: AudioContext) {
  const start = context.currentTime;
  const tone = context.createOscillator();
  const volume = context.createGain();
  tone.frequency.setValueAtTime(660, start);
  tone.frequency.setValueAtTime(880, start + 0.12);
  volume.gain.setValueAtTime(0.10, start);
  volume.gain.exponentialRampToValueAtTime(0.001, start + 0.32);
  tone.connect(volume).connect(context.destination);
  tone.start(start);
  tone.stop(start + 0.32);
}

export function TechnicianRealtime({ children }: { children: ReactNode }) {
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState<Notice>();
  const [muted, setMuted] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const silent = useRef(false);

  function unlockAudio() {
    if (silent.current || typeof AudioContext === "undefined") return;
    try {
      audio.current ??= new AudioContext();
      if (audio.current.state === "suspended") void audio.current.resume().catch(() => {});
    } catch {
      // The visual notification remains available when the browser blocks audio.
    }
  }

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return;
    const client = browserClient();
    const channel = client.channel("technician-orders")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "service_orders" }, () => {
        setRevision((last) => last + 1);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "service_orders" }, ({ old, new: row }) => {
        setRevision((last) => last + 1);
        if (old.status !== "PEMBAHASAN_HARGA" || (row.status !== "DISETUJUI" && row.status !== "BATAL")) return;
        setNotice({ id: String(row.id), ticket: row.ticket_code, status: row.status });
        if (!silent.current && audio.current?.state === "running") chime(audio.current);
      })
      .subscribe((status) => { if (status === "SUBSCRIBED") setRevision((last) => last + 1); });
    return () => { void client.removeChannel(channel); };
  }, []);

  useEffect(() => {
    function unlock() {
      unlockAudio();
      if (audio.current?.state === "running") {
        window.removeEventListener("pointerdown", unlock);
        window.removeEventListener("keydown", unlock);
      }
    }
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      if (audio.current) void audio.current.close().catch(() => {});
      audio.current = null;
    };
  }, []);

  function toggleSound() {
    silent.current = !muted;
    setMuted(!muted);
    unlockAudio();
  }

  return (
    <Revision.Provider value={revision}>
      <TechnicianSound.Provider value={{ muted, toggle: toggleSound }}>
        {children}
        {notice && (
          <aside
            className={`fixed inset-x-3.5 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex items-center gap-2 rounded-2xl border p-2.5 shadow-lg sm:inset-x-auto sm:right-6 sm:w-96 md:bottom-6 ${notice.status === "BATAL" ? "border-rose-200 bg-rose-50 text-rose-950" : "border-[#bdcdb9] bg-[#edf2e9] text-primary"}`}
            role="status"
          >
            <Icon name={notice.status === "BATAL" ? "alert-circle" : "check-circle"} className="ml-1 size-5 shrink-0" />
            <Link href={`/technician/orders/${notice.id}`} onClick={() => setNotice(undefined)} className="grid min-h-11 min-w-0 flex-1 content-center rounded-lg text-sm">
              <strong className="break-words">{notice.ticket} · {statusLabel[notice.status]}</strong>
              <span>{notice.status === "BATAL" ? "Rakit ulang unit" : "Unit siap dikerjakan"}</span>
            </Link>
            <button type="button" className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-black/5" aria-label="Tutup notifikasi" onClick={() => setNotice(undefined)}>
              <Icon name="x" className="size-5" />
            </button>
          </aside>
        )}
      </TechnicianSound.Provider>
    </Revision.Provider>
  );
}
