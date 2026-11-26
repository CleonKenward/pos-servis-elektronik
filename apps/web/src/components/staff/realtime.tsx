"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { browserClient } from "@/lib/supabase/browser";
import { statusLabel } from "@/lib/orders/staff-ui";

const Revision = createContext(0);
export const useOrderRevision = () => useContext(Revision);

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

  return <Revision.Provider value={revision}>
    <div className="notification-tools">
      <button type="button" className="staff-button secondary" aria-pressed={muted} onClick={() => {
        silent.current = !muted;
        setMuted(!muted);
        unlockAudio();
      }}>{muted ? "Suara mati" : "Suara aktif"}</button>
    </div>
    {notice && <aside className={`order-notice ${notice.status === "BATAL" ? "cancelled" : ""}`} role="status">
      <Link href={`/technician/orders/${notice.id}`} onClick={() => setNotice(undefined)}>
        <strong>{notice.ticket} · {statusLabel[notice.status]}</strong>
        <span>{notice.status === "BATAL" ? "Rakit ulang unit" : "Unit siap dikerjakan"}</span>
      </Link>
      <button type="button" className="staff-button secondary" aria-label="Tutup notifikasi" onClick={() => setNotice(undefined)}>×</button>
    </aside>}
    {children}
  </Revision.Provider>;
}
