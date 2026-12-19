"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/orders/state-machine";
import { staffRequest, useStaffResource } from "@/lib/orders/staff-api";
import { dateTime, statusLabel, technicianStatuses, type QueueOrder } from "@/lib/orders/staff-ui";
import { useOrderRevision } from "./realtime";

type StaffRole = "admin" | "technician";
type StatusFilter = OrderStatus | "";

const statusTones: Record<OrderStatus, string> = {
  BELUM_DIKERJAKAN: "bg-[#eceee8] text-[#43534a]",
  PENGECEKAN: "bg-[#e2edea] text-[#254d48]",
  PEMBAHASAN_HARGA: "bg-[#fff0cb] text-[#694400]",
  DISETUJUI: "bg-[#e0eedc] text-[#235033]",
  DALAM_PENGERJAAN: "bg-[#e2edea] text-[#254d48]",
  SELESAI: "bg-[#e0eedc] text-[#235033]",
  BATAL: "bg-[#fae7e4] text-[#87372d]",
  PENGEMBALIAN: "bg-sand/20 text-[#614421]",
  SUDAH_DIAMBIL: "bg-[#e0eedc] text-[#235033]",
  KEDALUWARSA: "bg-[#fae7e4] text-[#87372d]",
};

const overviewFilters: Record<StaffRole, { filter: StatusFilter; label: string }[]> = {
  admin: [
    { filter: "", label: "Semua tiket" },
    { filter: "PEMBAHASAN_HARGA", label: "Tunggu jawaban" },
    { filter: "SELESAI", label: "Servis selesai" },
  ],
  technician: [
    { filter: "", label: "Antrean kerja" },
    { filter: "DISETUJUI", label: "Disetujui" },
    { filter: "DALAM_PENGERJAAN", label: "Dikerjakan" },
  ],
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`inline-flex w-fit max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold leading-snug ${statusTones[status]}`}>
      <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
      {statusLabel[status]}
    </span>
  );
}

export function BotHealth() {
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

  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-semibold leading-tight ${online === true ? "border-[#a6d2a755] bg-[#164d3b] text-[#d6f1cf]" : online === false ? "border-accent/50 bg-[#473b16] text-[#ffdf88]" : "border-white/25 bg-white/10 text-primary-foreground"}`}>
      <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
      WA Bot {online === undefined ? "memeriksa…" : online ? "online" : "offline"}
    </span>
  );
}

function QueueOverview({ role, orders, status, onSelect }: {
  role: StaffRole;
  orders: QueueOrder[] | undefined;
  status: StatusFilter;
  onSelect: (status: StatusFilter) => void;
}) {
  const admin = role === "admin";

  return (
    <section className="relative isolate overflow-hidden rounded-3xl bg-primary p-4 text-primary-foreground [background-image:radial-gradient(ellipse_at_top_right,#285646,transparent_54%)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 sm:gap-5">
        <div>
          <h1 className="text-[clamp(1.85rem,6vw,2.625rem)] font-bold leading-tight tracking-tight">{admin ? "Antrean servis" : "Antrean kerja"}</h1>
          <p className="mt-1 max-w-sm text-sm text-[#dee9df] sm:text-base">
            {admin ? "Cari tiket dan pantau progres servis." : "Servis yang disetujui tampil paling atas."}
          </p>
        </div>
        {admin && (
          <Link href="/admin/orders/new" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent px-3.5 text-sm font-bold text-accent-foreground transition-colors hover:bg-[#ffd05b] focus-visible:outline-white">
            <Icon name="plus" className="size-5" />
            Terima barang
          </Link>
        )}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 sm:mt-6 sm:gap-3">
        {overviewFilters[role].map(({ filter, label }) => {
          const count = orders && (filter ? orders.filter((order) => order.status === filter).length : orders.length);
          return (
            <button
              key={label}
              type="button"
              aria-pressed={status === filter}
              onClick={() => onSelect(filter)}
              className="grid min-h-[4.25rem] min-w-0 content-start gap-1 rounded-2xl border border-white/15 bg-white/[0.07] px-2.5 py-2.5 text-left transition-colors hover:bg-white/15 focus-visible:outline-white aria-pressed:border-[#ffba00]/80 aria-pressed:bg-white/10 sm:px-4 sm:py-3"
            >
              <span className="text-xl font-bold leading-none tabular-nums sm:text-2xl">{count ?? "—"}</span>
              <span className="text-xs font-medium leading-tight text-[#dee9df] sm:text-sm">{label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

type QueueResult = ReturnType<typeof useStaffResource<QueueOrder[]>>;
type QueueItemsProps = {
  role: StaffRole;
  status: StatusFilter;
  revision: number;
  isFiltered: boolean;
  onRefresh: () => void;
  onReset: () => void;
};

function FilteredQueueItems({ path, ...props }: QueueItemsProps & { path: string }) {
  const result = useStaffResource<QueueOrder[]>(path, props.revision);
  return <QueueItems {...props} result={result} />;
}

function QueueItems({ role, status, revision, isFiltered, onRefresh, onReset, result }: QueueItemsProps & { result: QueueResult }) {
  const entries = result?.data;
  const orders = role === "technician" && !status && entries
    ? [...entries].sort((a, b) => Number(b.status === "DISETUJUI") - Number(a.status === "DISETUJUI"))
    : entries;
  const loading = result?.revision !== revision;

  return (
    <section aria-labelledby="queue-results">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
        <div className="flex flex-wrap items-center gap-x-2.5">
          <h2 id="queue-results" className="text-lg font-bold tracking-tight text-primary">Tiket servis</h2>
          {orders && (
            <span role="status" className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
              {orders.length} hasil
            </span>
          )}
        </div>
        <button type="button" onClick={onRefresh} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2.5 text-xs font-semibold text-primary transition-colors hover:bg-[#e4ece1] disabled:text-muted-foreground sm:text-sm">
          <Icon name={loading ? "loader" : "refresh"} className={`size-4 ${loading ? "motion-safe:animate-spin" : ""}`} />
          {loading ? "Memuat…" : "Muat ulang"}
        </button>
      </div>
      {!result && <p className="sr-only" role="status">Memuat antrean…</p>}
      {result?.error && !loading && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900" role="alert">
          <Icon name="alert-circle" className="size-5 shrink-0" />
          <p>{result.error}</p>
        </div>
      )}
      {orders?.length === 0 && (
        <div className="grid justify-items-center gap-2 rounded-2xl border border-dashed border-border bg-card px-4 py-7 text-center">
          <span className="grid size-11 place-items-center rounded-xl bg-[#e4ece1] text-primary">
            <Icon name="inbox" className="size-5" />
          </span>
          <p className="font-semibold text-primary">{isFiltered ? "Tiket tidak ditemukan" : "Belum ada tiket di antrean"}</p>
          {isFiltered && (
            <button type="button" className="min-h-11 rounded-xl border border-border px-3 text-sm font-semibold text-primary hover:bg-background" onClick={onReset}>
              Tampilkan semua
            </button>
          )}
          {!isFiltered && role === "admin" && (
            <Link href="/admin/orders/new" className="inline-flex min-h-11 items-center rounded-xl border border-border px-3 text-sm font-semibold text-primary hover:bg-background">
              Terima barang
            </Link>
          )}
        </div>
      )}
      {orders && orders.length > 0 && (
        <ul className="grid gap-2" aria-busy={loading}>
          {orders.map((order) => (
            <li key={order.id}>
              <Link
                href={`/${role}/orders/${order.id}`}
                className="group grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-2.5 rounded-2xl border border-border bg-card p-3 transition-colors hover:border-sage sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:gap-x-3.5 sm:p-4"
              >
                <span className="grid size-10 self-start place-items-center rounded-xl bg-[#e8eee4] text-primary sm:row-span-2 sm:size-11 sm:self-center">
                  <Icon name="package" className="size-5" />
                </span>
                <div className="grid min-w-0 gap-0.5 [overflow-wrap:anywhere] sm:row-span-2">
                  <span className="font-mono text-[11px] font-semibold leading-snug text-muted-foreground">{order.ticket_code}</span>
                  <strong className="text-base leading-tight text-primary">{order.device_name}</strong>
                  <span className="text-sm leading-snug text-muted-foreground">
                    {order.customer?.name ?? "Pelanggan"}
                    {role === "admin" && order.customer?.phone_wa && ` · ${order.customer.phone_wa}`}
                  </span>
                </div>
                <span className="col-start-3 row-start-1 grid size-6 place-items-center rounded-md text-[#456756] group-hover:bg-[#e4ece1] sm:col-start-4 sm:row-span-2 sm:size-8">
                  <Icon name="chevron-right" className="size-5" />
                </span>
                <div className="col-span-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-border pt-2.5 sm:col-span-1 sm:col-start-3 sm:row-span-2 sm:row-start-1 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
                  <StatusBadge status={order.status} />
                  <time dateTime={order.created_at} className="text-xs leading-snug text-muted-foreground">{dateTime(order.created_at)}</time>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function OrderQueue({ role }: { role: StaffRole }) {
  const admin = role === "admin";
  const [status, setStatus] = useState<StatusFilter>("");
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [refresh, setRefresh] = useState(0);
  const searchInput = useRef<HTMLInputElement>(null);
  const revision = useOrderRevision() + refresh;

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(input.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [input]);

  const overview = useStaffResource<QueueOrder[]>(admin ? "/api/orders" : "/api/orders?scope=work", revision);
  const isFiltered = Boolean(status || search);
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  else if (!admin) params.set("scope", "work");
  if (search) params.set("search", search);

  function clearSearch() {
    setInput("");
    setSearch("");
  }

  function resetFilters() {
    clearSearch();
    setStatus("");
    searchInput.current?.focus();
  }

  const itemProps = {
    role, status, revision, isFiltered,
    onRefresh: () => setRefresh((last) => last + 1),
    onReset: resetFilters,
  };

  return (
    <div className="grid gap-4 sm:gap-5">
      <QueueOverview role={role} orders={overview?.data} status={status} onSelect={setStatus} />
      <section aria-label="Filter antrean" className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <div className="flex min-w-0 items-center rounded-xl border border-[#788a77] bg-card focus-within:border-primary">
          <label htmlFor="queue-search" className="sr-only">{admin ? "Cari tiket, nama, atau nomor WhatsApp" : "Cari tiket atau nama pelanggan"}</label>
          <Icon name="search" className="ml-3 size-[18px] shrink-0 text-muted-foreground" />
          <input
            id="queue-search"
            ref={searchInput}
            type="search"
            placeholder={admin ? "Cari tiket, nama, atau no. WA" : "Cari tiket atau nama pelanggan"}
            value={input}
            maxLength={150}
            onChange={(event) => setInput(event.target.value)}
            className="min-h-11 w-full min-w-0 rounded-xl border-0 bg-transparent py-2 pl-2 pr-3 text-base placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
          />
          {input && (
            <button type="button" className="grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:text-primary" aria-label="Bersihkan pencarian" onClick={() => {
              clearSearch();
              searchInput.current?.focus();
            }}>
              <Icon name="x" className="size-5" />
            </button>
          )}
        </div>
        <div className="relative min-w-0">
          <label htmlFor="queue-status" className="sr-only">Status tiket</label>
          <select id="queue-status" className="min-h-11 w-full appearance-none rounded-xl border border-[#788a77] bg-card px-3 pr-10 text-base font-semibold text-primary" value={status} onChange={(event) => setStatus(event.target.value as StatusFilter)}>
            <option value="">Semua status</option>
            {(admin ? ORDER_STATUSES : technicianStatuses).map((filter) => <option key={filter} value={filter}>{statusLabel[filter]}</option>)}
          </select>
          <Icon name="chevrons-up-down" className="pointer-events-none absolute right-3 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" />
        </div>
      </section>
      {isFiltered
        ? <FilteredQueueItems {...itemProps} path={`/api/orders?${params}`} />
        : <QueueItems {...itemProps} result={overview} />}
    </div>
  );
}
