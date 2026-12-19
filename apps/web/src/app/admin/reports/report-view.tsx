"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { useStaffResource } from "@/lib/orders/staff-api";
import { dateTime, rupiah } from "@/lib/orders/staff-ui";
import type { DailyReport } from "@/lib/payments/reports";
import { cn } from "@/lib/utils";

const minDate = "0001-01-01";
const maxDate = "9999-12-31";
const calendarDate = new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "Asia/Jakarta" });
const percent = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 1 });

const methods = {
  CASH: { key: "totalCash", label: "Tunai", icon: "banknote", surface: "bg-[#dce9d9] text-primary", bar: "bg-[#a9cca4]" },
  QRIS: { key: "totalQris", label: "QRIS", icon: "qr-code", surface: "bg-[#f4e7c4] text-[#543916]", bar: "bg-accent" },
} as const;

const counts = [
  { key: "ordersReceived", label: "Tiket masuk", icon: "inbox", surface: "bg-[#dce9d9]", symbol: "bg-[#bdcfb7]" },
  { key: "ordersCompleted", label: "Servis selesai", icon: "check-circle", surface: "bg-[#f4e7c4]", symbol: "bg-[#ecd59c]" },
  { key: "ordersPickedUp", label: "Barang diambil", icon: "package", surface: "bg-[#e2e9cb]", symbol: "bg-[#ccd7a9]" },
] as const;

type Transaction = DailyReport["transactions"][number];
type MethodFilter = "ALL" | Transaction["method"];
const filters = [
  { value: "ALL", label: "Semua" },
  { value: "CASH", label: "Tunai" },
  { value: "QRIS", label: "QRIS" },
] as const;

function shiftDate(date: string, days: number) {
  const day = new Date(date + "T00:00:00Z");
  day.setUTCDate(day.getUTCDate() + days);
  const shifted = day.toISOString().slice(0, 10);
  return shifted >= minDate && shifted <= maxDate ? shifted : undefined;
}

function ReportDates({ date, today, onChange }: { date: string; today: string; onChange: (date: string) => void }) {
  const previous = shiftDate(date, -1);
  const next = shiftDate(date, 1);
  const yesterday = shiftDate(today, -1);
  const dateButton = "bg-primary px-0 text-primary-foreground hover:bg-[#22573f] focus-visible:outline-primary";

  return (
    <div className="min-w-0 rounded-2xl border border-[#b7c9af] bg-[#dce9d9] p-3 text-primary lg:w-[21rem]">
      <label htmlFor="report-date" className="mb-2 block text-sm font-bold">Tanggal laporan (WIB)</label>
      <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] gap-1.5">
        <Button type="button" className={dateButton} aria-label="Hari sebelumnya" disabled={!previous} onClick={() => { if (previous) onChange(previous); }}>
          <Icon name="arrow-left" className="size-4" />
        </Button>
        <input
          id="report-date"
          type="date"
          value={date}
          min={minDate}
          max={maxDate}
          onChange={(event) => {
            if (event.currentTarget.value && event.currentTarget.validity.valid) onChange(event.currentTarget.value);
          }}
          required
          className="min-h-11 w-full min-w-0 max-w-full rounded-xl border border-[#677e65] bg-[#edf3e8] px-2 text-base font-semibold text-primary"
        />
        <Button type="button" className={dateButton} aria-label="Hari berikutnya" disabled={!next} onClick={() => { if (next) onChange(next); }}>
          <Icon name="arrow-right" className="size-4" />
        </Button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button type="button" className="border border-[#677e65] bg-transparent px-1 text-primary hover:bg-[#c5d8bd] aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground" aria-pressed={date === today} onClick={() => onChange(today)}>
          Hari ini
        </Button>
        <Button type="button" className="border border-[#677e65] bg-transparent px-1 text-primary hover:bg-[#c5d8bd] aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground" aria-pressed={date === yesterday} disabled={!yesterday} onClick={() => { if (yesterday) onChange(yesterday); }}>
          Kemarin
        </Button>
      </div>
    </div>
  );
}

function RevenueSummary({ report }: { report: DailyReport }) {
  const amountTotal = report.totalCash + report.totalQris;
  const shares = { totalCash: amountTotal > 0 ? report.totalCash / amountTotal : 0, totalQris: amountTotal > 0 ? report.totalQris / amountTotal : 0 };

  return (
    <section aria-labelledby="report-revenue" className="grid min-w-0 gap-5 rounded-[1.5rem] border border-[#1d5942] bg-[#173f30] p-4 text-primary-foreground sm:p-6 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:items-center lg:gap-8">
      <div className="min-w-0">
        <h2 id="report-revenue" className="flex items-center gap-2.5 text-base font-semibold">
          <Icon name="wallet" className="size-5 shrink-0 text-accent" />Total omzet
        </h2>
        <p className="mt-1.5 text-[2.125rem] font-bold leading-tight tracking-tight tabular-nums [overflow-wrap:anywhere] sm:text-4xl xl:text-5xl">{rupiah.format(report.totalRevenue)}</p>
        <time dateTime={report.date} className="mt-2 block text-sm text-[#dbe9d5]">{calendarDate.format(new Date(report.date + "T00:00:00Z"))}</time>
      </div>
      <div className="grid min-w-0 gap-3">
        <div className="flex h-3 overflow-hidden rounded-full bg-[#395d4c]" aria-hidden="true">
          {Object.values(methods).map(({ key, bar }) => (
            <div key={key} className={bar} style={{ width: String(shares[key] * 100) + "%" }} />
          ))}
        </div>
        <dl className="grid grid-cols-2 gap-2 sm:gap-3">
          {Object.values(methods).map(({ key, label, icon, surface }) => (
            <div key={key} className={cn("min-w-0 rounded-xl px-2.5 py-2.5 sm:px-3 sm:py-3", surface)}>
              <dt className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs font-bold sm:text-sm">
                <Icon name={icon} className="size-4 shrink-0" />{label}
              </dt>
              <dd className="mt-1.5 grid gap-0.5">
                <span className="text-sm font-bold leading-tight tabular-nums [overflow-wrap:anywhere] sm:text-lg">{rupiah.format(report[key])}</span>
                <span className="text-xs font-semibold tabular-nums">{percent.format(shares[key])} dari omzet</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function MethodTag({ method }: { method: Transaction["method"] }) {
  const { label, surface } = methods[method];
  return <span className={cn("inline-flex w-fit rounded-full px-2 py-1 text-xs font-bold leading-none", surface)}>{label}</span>;
}

function TransactionList({ transactions, filter, onFilterChange }: {
  transactions: DailyReport["transactions"];
  filter: MethodFilter;
  onFilterChange: (filter: MethodFilter) => void;
}) {
  const cashCount = transactions.filter(({ method }) => method === "CASH").length;
  const methodCount = { ALL: transactions.length, CASH: cashCount, QRIS: transactions.length - cashCount };
  const displayed = filter === "ALL" ? transactions : transactions.filter(({ method }) => method === filter);

  return (
    <section className="grid min-w-0 gap-3 rounded-[1.5rem] border border-[#b8ccb0] bg-[#e2ebdb] p-3.5 sm:gap-4 sm:p-6" aria-labelledby="daily-transactions">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h2 id="daily-transactions" className="flex items-center gap-2.5 text-lg font-bold text-primary">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#c1d6b8]">
            <Icon name="file-text" className="size-[18px]" />
          </span>
          Transaksi lunas
        </h2>
        <span role="status" className="text-sm font-semibold tabular-nums text-primary">{displayed.length} transaksi</span>
      </div>
      <div role="group" aria-label="Filter metode pembayaran" className="grid grid-cols-3 gap-1.5 sm:max-w-md sm:gap-2">
        {filters.map(({ value, label }) => (
          <Button
            key={value}
            type="button"
            className="min-w-0 gap-1 border border-[#6d856a] bg-transparent px-0.5 text-primary hover:bg-[#c6d8bf] aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground sm:gap-2 sm:px-2"
            aria-label={label}
            aria-pressed={filter === value}
            aria-controls="daily-transactions-content"
            onClick={() => onFilterChange(value)}
          >
            {label}<span aria-hidden="true" className="rounded-full bg-sage/25 px-1.5 py-0.5 text-[11px] leading-none tabular-nums">{methodCount[value]}</span>
          </Button>
        ))}
      </div>
      <div id="daily-transactions-content" className="min-w-0">
        {displayed.length ? <>
          <ul className="grid gap-2 lg:hidden">
            {displayed.map((transaction) => (
              <li key={transaction.id} className="min-w-0">
                <Link className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-2 rounded-xl border border-[#b9c9ad] bg-[#f0f3e6] p-3 transition-colors hover:border-primary hover:bg-[#e7eedc]" href={"/admin/orders/" + transaction.order_id}>
                  <div className="grid min-w-0 gap-1">
                    <span className="font-mono text-xs font-bold text-primary [overflow-wrap:anywhere]">{transaction.ticket_code}</span>
                    <strong className="text-sm [overflow-wrap:anywhere]">{transaction.device_name}</strong>
                    <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{transaction.customer_name}</p>
                  </div>
                  <Icon name="chevron-right" className="row-span-2 size-4 self-center text-primary" />
                  <div className="grid gap-1.5 border-t border-[#bdcdb3] pt-2">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <strong className="font-bold tabular-nums text-primary [overflow-wrap:anywhere]">{rupiah.format(transaction.amount)}</strong>
                      <MethodTag method={transaction.method} />
                    </p>
                    <time dateTime={transaction.paid_at} className="text-xs text-muted-foreground">{dateTime(transaction.paid_at)}</time>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <table className="hidden w-full table-fixed overflow-hidden rounded-xl bg-[#f0f3e6] text-left text-sm lg:table">
            <thead className="bg-[#c8dac0] text-xs font-bold text-primary">
              <tr>
                <th scope="col" className="w-[27%] p-3">Tiket dan unit</th>
                <th scope="col" className="w-[20%] px-2 py-3">Pelanggan</th>
                <th scope="col" className="w-[12%] px-2 py-3">Metode</th>
                <th scope="col" className="w-[22%] px-2 py-3">Waktu</th>
                <th scope="col" className="w-[19%] p-3 text-right">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d3dec9]">
              {displayed.map((transaction) => (
                <tr key={transaction.id}>
                  <td className="px-3 py-1 [overflow-wrap:anywhere]">
                    <Link className="inline-flex min-h-11 items-center gap-1 rounded-sm font-mono text-sm font-semibold text-primary hover:underline" href={"/admin/orders/" + transaction.order_id}>
                      {transaction.ticket_code}<Icon name="chevron-right" className="size-4 shrink-0" />
                    </Link>
                    <p className="pb-2 text-muted-foreground">{transaction.device_name}</p>
                  </td>
                  <td className="p-2 [overflow-wrap:anywhere]">{transaction.customer_name}</td>
                  <td className="p-2"><MethodTag method={transaction.method} /></td>
                  <td className="p-2 text-muted-foreground"><time dateTime={transaction.paid_at}>{dateTime(transaction.paid_at)}</time></td>
                  <td className="p-3 text-right font-semibold tabular-nums text-primary [overflow-wrap:anywhere]">{rupiah.format(transaction.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </> : (
          <div className="flex items-center gap-3 rounded-xl bg-[#d4e2ce] p-4 text-sm text-primary">
            <Icon name="inbox" className="size-5 shrink-0" />
            {filter === "ALL" ? "Belum ada transaksi lunas pada tanggal ini." : "Belum ada transaksi " + methods[filter].label + " pada tanggal ini."}
          </div>
        )}
      </div>
    </section>
  );
}

export function DailyReportView({ initialDate }: { initialDate: string }) {
  const [date, setDate] = useState(initialDate);
  const [revision, setRevision] = useState(0);
  const [methodFilter, setMethodFilter] = useState<MethodFilter>("ALL");
  const result = useStaffResource<DailyReport>("/api/reports/daily?date=" + encodeURIComponent(date), revision);
  const loading = result?.revision !== revision;
  const report = loading ? undefined : result?.data;

  return (
    <div className="mx-auto grid max-w-5xl gap-3.5 sm:gap-4">
      <header className="grid min-w-0 items-center gap-4 rounded-[1.5rem] bg-primary bg-[radial-gradient(ellipse_at_top_right,_#346447,_transparent_65%)] p-4 text-primary-foreground sm:p-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-6">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground sm:size-14 sm:rounded-2xl">
            <Icon name="chart" className="size-6 sm:size-7" />
          </span>
          <h1 className="text-2xl font-bold leading-tight tracking-tight sm:text-4xl">Rekap omzet harian</h1>
        </div>
        <ReportDates date={date} today={initialDate} onChange={setDate} />
      </header>
      {loading && (
        <p className="flex min-h-16 items-center gap-3 rounded-2xl border border-[#c0ceaf] bg-[#e0ead8] p-4 text-sm font-semibold text-primary" role="status">
          <Icon name="loader" className="size-5 motion-safe:animate-spin" />Memuat rekap…
        </p>
      )}
      {!loading && result?.error && (
        <section className="grid justify-items-start gap-3 rounded-2xl border border-[#dab3ae] bg-[#f6e6e2] p-4">
          <p className="text-sm text-rose-900" role="alert">{result.error}</p>
          <Button type="button" onClick={() => setRevision((last) => last + 1)}>Muat ulang</Button>
        </section>
      )}
      {report && <>
        <RevenueSummary report={report} />
        <dl className="grid min-w-0 grid-cols-3 gap-1.5 sm:gap-3">
          {counts.map(({ key, label, icon, surface, symbol }) => (
            <div key={key} className={cn("grid min-w-0 content-start gap-2 rounded-xl p-2.5 text-primary sm:rounded-2xl sm:p-4", surface)}>
              <div className={cn("grid size-7 place-items-center rounded-lg sm:size-9", symbol)}><Icon name={icon} className="size-4 sm:size-5" /></div>
              <dt className="text-xs font-semibold leading-tight sm:text-sm">{label}</dt>
              <dd className="text-xl font-bold leading-none tabular-nums [overflow-wrap:anywhere] sm:text-2xl">{report[key]}</dd>
            </div>
          ))}
        </dl>
        <TransactionList transactions={report.transactions} filter={methodFilter} onFilterChange={setMethodFilter} />
      </>}
    </div>
  );
}