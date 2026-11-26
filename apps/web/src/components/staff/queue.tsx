"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/orders/state-machine";
import { staffRequest, useStaffResource } from "@/lib/orders/staff-api";
import { dateTime, statusLabel, technicianStatuses, type QueueOrder } from "@/lib/orders/staff-ui";
import { useOrderRevision } from "./realtime";

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className="order-status" data-status={status}>{statusLabel[status]}</span>;
}

function BotHealth() {
  const [online, setOnline] = useState<boolean>();
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function check() {
      if (pending) return;
      pending = true;
      try {
        const result = await staffRequest<{ online: boolean }>("/api/wa-bot/health", { signal: controller.signal });
        if (!controller.signal.aborted) setOnline(result.online);
      } catch {
        if (!controller.signal.aborted) setOnline(false);
      } finally {
        pending = false;
      }
    }
    void check();
    const timer = window.setInterval(check, 30_000);
    return () => { window.clearInterval(timer); controller.abort(); };
  }, []);
  return <span className="bot-health" data-online={online === true}><i /> WA Bot {online === undefined ? "· Memeriksa…" : online ? "Online" : "Offline"}</span>;
}

export function OrderQueue({ role }: { role: "admin" | "technician" }) {
  const admin = role === "admin";
  const [status, setStatus] = useState<OrderStatus | "">("");
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [refresh, setRefresh] = useState(0);
  const revision = useOrderRevision();
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(input.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [input]);

  const params = new URLSearchParams();
  if (status) params.set("status", status);
  else if (!admin) params.set("scope", "work");
  if (search) params.set("search", search);
  const result = useStaffResource<QueueOrder[]>(`/api/orders?${params}`, refresh + revision);
  const entries = result?.data;
  const orders = !admin && !status && entries
    ? [...entries].sort((a, b) => Number(b.status === "DISETUJUI") - Number(a.status === "DISETUJUI"))
    : entries;

  return <>
    <div className="staff-heading">
      <div><h1>{admin ? "Antrean Servis" : "Antrean Kerja"}</h1><p>{admin ? "Kelola tiket dan pantau progres servis." : "Pilih tiket untuk melanjutkan pekerjaan."}</p></div>
      {admin && <BotHealth />}
    </div>
    <section className="queue-tools" aria-label="Filter antrean">
      {admin && <label className="staff-search"><span className="sr-only">Cari tiket, nama, atau nomor WA</span>
        <input type="search" placeholder="Cari tiket, nama, atau nomor WA" value={input} maxLength={150} onChange={(event) => setInput(event.target.value)} />
      </label>}
      <div className="status-filters" aria-label="Status">
        <button type="button" aria-pressed={!status} onClick={() => setStatus("")}>Semua</button>
        {(admin ? ORDER_STATUSES : technicianStatuses).map((filter) =>
          <button type="button" key={filter} aria-pressed={filter === status} onClick={() => setStatus(filter)}>{statusLabel[filter]}</button>,
        )}
      </div>
    </section>
    <div className="queue-caption">
      <h2>{orders ? `${orders.length} tiket` : "Tiket servis"}</h2>
      <button type="button" className="staff-button secondary" onClick={() => setRefresh((last) => last + 1)}>Muat ulang</button>
    </div>
    {!result && <p className="staff-card" role="status">Memuat antrean…</p>}
    {result?.error && <p className="staff-error" role="alert">{result.error}</p>}
    {orders?.length === 0 && <p className="staff-card">Tidak ada tiket yang cocok.</p>}
    {orders && orders.length > 0 && <ul className="queue-list">
      {orders.map((order) => <li key={order.id}>
        <Link href={`/${role}/orders/${order.id}`} className="queue-item">
          <div className="queue-main">
            <span className="ticket-code">{order.ticket_code}</span>
            <strong>{order.device_name}</strong>
            <span>{order.customer?.name ?? "Customer"}{admin && order.customer?.phone_wa ? ` · ${order.customer.phone_wa}` : ""}</span>
          </div>
          <div className="queue-meta"><StatusBadge status={order.status} /><small>{dateTime(order.created_at)}</small></div>
          <span className="queue-arrow" aria-hidden="true">›</span>
        </Link>
      </li>)}
    </ul>}
  </>;
}
