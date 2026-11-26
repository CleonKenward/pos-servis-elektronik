import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { DailyReport } from "./reports";

const db = new PGlite();
const admin = "0dfb0e1d-f782-48c3-ac56-8645c89f669e";
const proofPath = "orders/SRV-2611-001/receipt.webp";

beforeAll(async () => {
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS 'SELECT NULL::uuid';
    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets (
      id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
    );
    CREATE TABLE storage.objects (bucket_id text);
    CREATE PUBLICATION supabase_realtime;
  `);
  for (const migration of ["0001_init", "0002_order_workflow", "0003_realtime_order_status", "0004_pos_payments"]) {
    const source = await readFile(new URL(`../../../../../supabase/migrations/${migration}.sql`, import.meta.url), "utf8");
    await db.exec(source);
  }
  await db.query("INSERT INTO auth.users VALUES ($1)", [admin]);
  await db.query("INSERT INTO users (id, name, email, role) VALUES ($1, 'Admin', 'admin@example.test', 'ADMIN')", [admin]);
  await db.exec("SET ROLE service_role");
}, 20_000);

afterAll(() => db.close());

beforeEach(async () => {
  await db.exec(`
    RESET ROLE;
    TRUNCATE payments, status_logs, order_photos, service_orders, customers RESTART IDENTITY;
    INSERT INTO customers (name, phone_wa) VALUES ('Budi', '628111111111');
    SET ROLE service_role;
  `);
});

async function addOrder(id: number, amount: number, createdAt = "2026-11-26T00:00:00+07:00", status = "SELESAI") {
  const token = String(id).padStart(32, "0");
  await db.query(`
    INSERT INTO service_orders (id, ticket_code, tracking_token, customer_id, device_name, initial_complaint,
      status, estimated_price, created_at)
    VALUES ($1, $2, $3, 1, 'Laptop', 'Mati total', $4, $5, $6)
  `, [id, `SRV-2611-${String(id).padStart(3, "0")}`, token, status, amount, createdAt]);
  return token;
}

async function pay(id: number, method: "CASH" | "QRIS", amount: number, pickup = false, proofId: number | null = null) {
  const { rows } = await db.query<{ result: unknown }>(
    "SELECT record_pos_payment($1, $2, $3, $4, $5, $6) AS result", [id, method, amount, proofId, pickup, admin],
  );
  return rows[0].result;
}

function pickupUnpaid() {
  return db.query("SELECT * FROM transition_service_order(1, 'SELESAI', 'SUDAH_DIAMBIL', 'ADMIN', $1, NULL, NULL, NULL, NULL, NULL, now())", [admin]);
}

describe("transaksi POS pada PostgreSQL", () => {
  it("menolak pengambilan sebelum lunas lalu mencatat Cash dan audit pengambilan sekaligus", async () => {
    await addOrder(1, 350_000);
    expect((await pickupUnpaid()).rows).toEqual([]);
    await expect(pay(1, "CASH", 349_999, true)).rejects.toMatchObject({ code: "PT409" });
    expect((await db.query("SELECT id FROM payments")).rows).toEqual([]);
    expect((await db.query("SELECT id FROM status_logs")).rows).toEqual([]);

    expect(await pay(1, "CASH", 350_000, true)).toMatchObject({
      order: { status: "SUDAH_DIAMBIL", payment_status: "PAID" },
      payment: { status: "PAID", method: "CASH", paid_at: expect.any(String), verified_by: admin },
    });
    await expect(pay(1, "CASH", 350_000, true)).rejects.toMatchObject({ code: "PT409" });
    expect((await db.query("SELECT status, actor_type, actor_id FROM status_logs")).rows).toEqual([
      { status: "SUDAH_DIAMBIL", actor_type: "ADMIN", actor_id: admin },
    ]);
    expect((await db.query("SELECT status FROM payments")).rows).toEqual([{ status: "PAID" }]);
  });

  it("memverifikasi baris bukti QRIS yang tepat tanpa mengambil unit", async () => {
    const token = await addOrder(1, 350_000.25);
    const otherToken = await addOrder(2, 350_000.25);
    await db.query("SELECT submit_qris_proof($1, $2)", [token, proofPath]);
    await db.query("SELECT submit_qris_proof($1, $2)", [otherToken, "orders/SRV-2611-002/other.webp"]);
    await expect(db.query("SELECT submit_qris_proof($1, $2)", [token, proofPath])).rejects.toMatchObject({ code: "PT409" });
    await expect(pay(1, "QRIS", 350_000.25, false, 2)).rejects.toMatchObject({ code: "PT409" });

    expect(await pay(1, "QRIS", 350_000.25, false, 1)).toMatchObject({
      order: { status: "SELESAI", payment_status: "PAID" },
      payment: { id: 1, status: "PAID", method: "QRIS", amount: 350_000.25 },
    });
    expect((await db.query("SELECT status, proof_image_url FROM payments WHERE id = 1")).rows).toEqual([
      { status: "PAID", proof_image_url: proofPath },
    ]);
    expect((await db.query("SELECT id FROM status_logs")).rows).toEqual([]);
    await expect(db.query("SELECT submit_qris_proof($1, $2)", [token, proofPath])).rejects.toMatchObject({ code: "PT409" });
  });

  it("menutup bukti yang belum diverifikasi setelah pelunasan tunai dan menolak bukti untuk pengembalian", async () => {
    const token = await addOrder(1, 350_000);
    const returnToken = await addOrder(2, 200_000, undefined, "PENGEMBALIAN");
    await expect(db.query("SELECT submit_qris_proof($1, $2)", [returnToken, proofPath])).rejects.toMatchObject({ code: "PT409" });
    await db.query("SELECT submit_qris_proof($1, $2)", [token, proofPath]);
    await pay(1, "CASH", 350_000);
    expect((await db.query("SELECT method, status FROM payments ORDER BY id")).rows).toEqual([
      { method: "QRIS", status: "EXPIRED" }, { method: "CASH", status: "PAID" },
    ]);
  });
});

describe("kalkulasi rekap harian WIB", () => {
  it("memakai rentang setengah terbuka, mengabaikan pembayaran pending, dan menghitung progres dari audit", async () => {
    const token = await addOrder(1, 100.15);
    const previousDay = await addOrder(2, 200.35, "2026-11-25T16:59:59.999Z");
    await addOrder(3, 999, "2026-11-26T17:00:00Z");
    await addOrder(4, 80);
    await db.query("SELECT submit_qris_proof($1, $2)", [previousDay, proofPath]);
    await pay(1, "CASH", 100.15);
    await pay(2, "QRIS", 200.35, false, 1);
    await pay(3, "CASH", 999);
    await db.query("SELECT submit_qris_proof($1, $2)", [await addOrder(5, 500, "2026-11-27T00:00:00+07:00"), proofPath]);
    await expect(db.query("SELECT submit_qris_proof($1, $2)", [token, proofPath])).rejects.toMatchObject({ code: "PT409" });
    await db.exec(`
      UPDATE payments SET paid_at = CASE order_id
        WHEN 1 THEN '2026-11-25T17:00:00Z'::timestamptz
        WHEN 2 THEN '2026-11-26T16:59:59.999Z'::timestamptz
        WHEN 3 THEN '2026-11-26T17:00:00Z'::timestamptz END
      WHERE status = 'PAID';
      INSERT INTO status_logs (order_id, status, actor_type, created_at) VALUES
        (1, 'SELESAI', 'TECHNICIAN', '2026-11-25T17:00:00Z'),
        (1, 'SUDAH_DIAMBIL', 'ADMIN', '2026-11-26T16:59:59.999Z'),
        (4, 'SUDAH_DIAMBIL', 'ADMIN', '2026-11-26T16:59:59.999Z'),
        (2, 'SELESAI', 'TECHNICIAN', '2026-11-25T16:59:59.999Z'),
        (3, 'SUDAH_DIAMBIL', 'ADMIN', '2026-11-26T17:00:00Z');
    `);
    const { rows: [{ report }] } = await db.query<{ report: DailyReport }>("SELECT daily_pos_report('2026-11-26') AS report");
    expect(report).toMatchObject({
      date: "2026-11-26",
      totalCash: 100.15,
      totalQris: 200.35,
      totalRevenue: 300.5,
      ordersReceived: 2,
      ordersCompleted: 1,
      ordersPickedUp: 2,
      ordersCompletedOrPickedUp: 2,
      transactions: [
        { order_id: "2", method: "QRIS", amount: 200.35 },
        { order_id: "1", method: "CASH", amount: 100.15 },
      ],
    });
    const { rows } = await db.query<{ report: DailyReport }>("SELECT daily_pos_report('2026-11-20') AS report");
    expect(rows[0].report).toMatchObject({ totalRevenue: 0, ordersReceived: 0, transactions: [] });
  });
});
