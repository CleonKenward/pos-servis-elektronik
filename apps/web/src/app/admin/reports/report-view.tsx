"use client";

import Link from "next/link";
import { useState } from "react";
import { useStaffResource } from "@/lib/orders/staff-api";
import { dateTime, rupiah } from "@/lib/orders/staff-ui";
import type { DailyReport } from "@/lib/payments/reports";

const summary = [
  { key: "totalCash", label: "Total Cash" },
  { key: "totalQris", label: "Total QRIS" },
  { key: "totalRevenue", label: "Total Omzet" },
] as const;

export function DailyReportView({ initialDate }: { initialDate: string }) {
  const [date, setDate] = useState(initialDate);
  const [revision, setRevision] = useState(0);
  const result = useStaffResource<DailyReport>(`/api/reports/daily?date=${encodeURIComponent(date)}`, revision);
  const report = result?.data;

  return <>
    <div className="staff-heading">
      <h1>Rekap Omzet Harian</h1>
      <label className="intake-section justify-self-start">
        Tanggal laporan (WIB)
        <input type="date" value={date} min="0001-01-01" max="9999-12-31" onChange={(event) => {
          if (event.currentTarget.value) setDate(event.currentTarget.value);
        }} required />
      </label>
    </div>
    {!result && <p className="staff-card" role="status">Memuat rekap…</p>}
    {result?.error && <section className="staff-card">
      <p className="staff-error" role="alert">{result.error}</p>
      <button type="button" className="staff-button secondary mt-2" onClick={() => setRevision((last) => last + 1)}>Muat Ulang</button>
    </section>}
    {report && <div className="grid gap-4">
      <dl className="grid gap-3 sm:grid-cols-3">
        {summary.map(({ key, label }) => <div key={key} className={`staff-card ${key === "totalRevenue" ? "report-total" : ""}`}>
          <dt className="text-sm font-semibold text-slate-600">{label}</dt>
          <dd className="mt-1 break-words text-2xl font-bold tabular-nums">{rupiah.format(report[key])}</dd>
        </div>)}
      </dl>
      <dl className="staff-card grid gap-3 text-sm sm:grid-cols-3">
        <div><dt>Order masuk</dt><dd className="text-lg font-bold">{report.ordersReceived}</dd></div>
        <div><dt>Servis selesai</dt><dd className="text-lg font-bold">{report.ordersCompleted}</dd></div>
        <div><dt>Barang sudah diambil</dt><dd className="text-lg font-bold">{report.ordersPickedUp}</dd></div>
      </dl>
      <section className="staff-card detail-section" aria-labelledby="daily-transactions">
        <h2 id="daily-transactions">Transaksi Lunas</h2>
        {report.transactions.length ? <div className="overflow-x-auto" tabIndex={0} role="region" aria-labelledby="daily-transactions">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="border-b text-slate-600">
              <tr>
                <th scope="col" className="p-2">Tiket dan Unit</th>
                <th scope="col" className="p-2">Customer</th>
                <th scope="col" className="p-2">Metode</th>
                <th scope="col" className="p-2">Waktu</th>
                <th scope="col" className="p-2 text-right">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {report.transactions.map((transaction) => <tr key={transaction.id}>
                <td className="p-2">
                  <Link className="font-semibold text-emerald-800 underline" href={`/admin/orders/${transaction.order_id}`}>{transaction.ticket_code}</Link>
                  <p>{transaction.device_name}</p>
                </td>
                <td className="p-2">{transaction.customer_name}</td>
                <td className="p-2">{transaction.method === "CASH" ? "Tunai" : "QRIS"}</td>
                <td className="p-2"><time dateTime={transaction.paid_at}>{dateTime(transaction.paid_at)}</time></td>
                <td className="whitespace-nowrap p-2 text-right font-semibold tabular-nums">{rupiah.format(transaction.amount)}</td>
              </tr>)}
            </tbody>
          </table>
        </div> : <p className="muted-text">Belum ada transaksi lunas pada tanggal ini.</p>}
      </section>
    </div>}
  </>;
}
