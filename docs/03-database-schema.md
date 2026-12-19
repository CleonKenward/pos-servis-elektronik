# 03 — Database Schema (PostgreSQL / Supabase)

## 1. Skema SQL 6 Tabel Inti
Simpan sebagai migrasi SQL di Supabase (`supabase/migrations/0001_init.sql`):

```sql
-- 1. Tabel Pengguna Staf (Admin & Teknisi)
-- id dihubungkan dengan auth.users(id) Supabase Auth
CREATE TABLE users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) UNIQUE NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('ADMIN', 'TECHNICIAN')),
  fcm_token TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tabel Customer
CREATE TABLE customers (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  phone_wa VARCHAR(20) UNIQUE NOT NULL, -- Format wajib: 628xxxxxxxxxx
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabel Order Servis
CREATE TABLE service_orders (
  id BIGSERIAL PRIMARY KEY,
  ticket_code VARCHAR(30) UNIQUE NOT NULL,         -- Contoh: SRV-2611-001
  tracking_token VARCHAR(64) UNIQUE NOT NULL,      -- Random hex/UUID untuk URL /track/[token]
  customer_id BIGINT NOT NULL REFERENCES customers(id),
  technician_id UUID REFERENCES users(id),

  -- Info Unit
  device_name VARCHAR(150) NOT NULL,
  initial_complaint TEXT NOT NULL,
  accessories TEXT,

  -- Diagnosa, Harga & Status
  diagnosis TEXT,
  estimated_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status VARCHAR(30) NOT NULL DEFAULT 'BELUM_DIKERJAKAN' CHECK (
    status IN (
      'BELUM_DIKERJAKAN', 'PENGECEKAN', 'PEMBAHASAN_HARGA',
      'DISETUJUI', 'DALAM_PENGERJAAN', 'SELESAI',
      'BATAL', 'PENGEMBALIAN', 'SUDAH_DIAMBIL', 'KEDALUWARSA'
    )
  ),
  approval_source VARCHAR(20) CHECK (
    approval_source IN ('WEB', 'MANUAL_WA', 'AUTO_TIMEOUT')
  ),

  -- Kontrol Cron Job & Tenggat Waktu
  quote_sent_at TIMESTAMPTZ,
  quote_reminder_sent BOOLEAN NOT NULL DEFAULT FALSE,
  ready_at TIMESTAMPTZ,
  reminder_date DATE,                              -- Hari kerja ke-4 (skip Minggu)
  pickup_deadline DATE,                            -- Hari kerja ke-5 (skip Minggu)
  reminder_day4_sent BOOLEAN NOT NULL DEFAULT FALSE,

  -- Ringkasan Pembayaran POS
  payment_status VARCHAR(20) NOT NULL DEFAULT 'UNPAID' CHECK (
    payment_status IN ('UNPAID', 'PAID')
  ),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Tabel Foto Kondisi Barang
CREATE TABLE order_photos (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  photo_url TEXT NOT NULL,
  stage VARCHAR(20) NOT NULL DEFAULT 'DROP_OFF' CHECK (
    stage IN ('DROP_OFF', 'AFTER_REPAIR')
  ),
  uploaded_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Tabel Riwayat Timeline Status
CREATE TABLE status_logs (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  status VARCHAR(30) NOT NULL,
  actor_type VARCHAR(20) NOT NULL CHECK (
    actor_type IN ('ADMIN', 'TECHNICIAN', 'CUSTOMER', 'SYSTEM')
  ),
  actor_id UUID,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Tabel Pembayaran POS
CREATE TABLE payments (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  amount NUMERIC(12, 2) NOT NULL,
  method VARCHAR(20) NOT NULL CHECK (method IN ('CASH', 'QRIS')),
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (
    status IN ('PENDING', 'PAID', 'EXPIRED')
  ),
  qris_reference_id VARCHAR(100),                  -- Opsional jika QRIS dinamis
  proof_image_url TEXT,                            -- Bukti bayar jika QRIS statis
  verified_by UUID REFERENCES users(id),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index untuk performa query antrean, tracking, dan cron job
CREATE INDEX idx_service_orders_status ON service_orders(status);
CREATE INDEX idx_service_orders_tracking_token ON service_orders(tracking_token);
CREATE INDEX idx_service_orders_pickup_deadline ON service_orders(pickup_deadline);
CREATE INDEX idx_service_orders_quote_sent_at ON service_orders(quote_sent_at);
CREATE INDEX idx_status_logs_order_id ON status_logs(order_id);
CREATE INDEX idx_order_photos_order_id ON order_photos(order_id);
CREATE INDEX idx_payments_order_id ON payments(order_id);
```

## 2. Aturan Format & Generator Data
- **Nomor WA (`phone_wa`)**: Bersihkan spasi/strip/tanda `+`. Jika diawali `08`, ubah menjadi `628`. Jika diawali `8`, tambahkan `62`. Tolak jika panjang < 10 atau > 15 digit.
- **Kode Tiket (`ticket_code`)**: Format `SRV-YYMM-XXX` mengikuti bulan WIB (contoh `SRV-2611-001`). Nomor urut global diambil dari sequence PostgreSQL dan memiliki minimal tiga digit.
- **Tracking Token (`tracking_token`)**: Gunakan `crypto.randomBytes(16).toString('hex')` (32 karakter acak aman) atau `crypto.randomUUID()`.
- **Supabase Storage Bucket**: Buat bucket `order-photos` (public read untuk URL foto di Web Tracking, upload hanya diizinkan untuk user terautentikasi dengan role `ADMIN`/`TECHNICIAN`).
- **Supabase Realtime**: Aktifkan publikasi Realtime pada tabel `service_orders` agar layar Teknisi menerima event perubahan status (`DISETUJUI` / `BATAL`) secara instan.
- Migrasi `0003_realtime_order_status.sql` mengatur `REPLICA IDENTITY FULL` pada `service_orders` agar event `UPDATE` bisa menyertakan status sebelum perubahan. Layar Teknisi membandingkannya dengan status baru untuk memicu notifikasi keputusan.

## 3. Transaksi Order Phase 2

Migrasi `supabase/migrations/0002_order_workflow.sql` menambahkan sequence `service_ticket_serial_seq` dan tiga fungsi yang hanya dapat dipanggil API server dengan peran Supabase `service_role`.
API membaca kunci server dari `SUPABASE_SERVICE_ROLE_KEY` di `apps/web/.env.local`.

- `next_service_ticket_serial(p_ticket_prefix)` mengambil nomor dari sequence dan melewati kode yang sudah dipakai dengan prefiks tersebut.
- `create_service_order(...)` menggabungkan upsert customer berdasarkan nomor WA, pembuatan order, penyimpanan foto `DROP_OFF`, dan audit status awal dalam satu transaksi.
- `transition_service_order(...)` memfilter perubahan berdasarkan ID dan status asal. Konfirmasi juga wajib cocok dengan status `PEMBAHASAN_HARGA`, dan pengambilan dari `SELESAI` mewajibkan pembayaran `PAID`. Jika perubahan berhasil, fungsi menulis audit status pada transaksi yang sama. Jika baris yang cocok kosong, API mengembalikan `409 Conflict`.

## 4. Pembayaran dan Rekap Phase 6

Migrasi `0004_pos_payments.sql` menambahkan bucket privat `qris-proofs` dengan batas 299.999 byte dan tipe WebP/JPEG. Untuk bukti statis, `payments.proof_image_url` menyimpan path objek. API detail order memberikan URL bertanda tangan yang berlaku 15 menit kepada Admin saat bukti menunggu verifikasi.

- `submit_qris_proof(...)` mengunci order dan menyimpan satu bukti `PENDING` dengan nominal dari `estimated_price`.
- `record_pos_payment(...)` mengunci order yang sama, memverifikasi bukti QRIS terpilih atau membuat transaksi Cash, dan menyetel kedua status pembayaran ke `PAID`. Sisa bukti `PENDING` pada order menjadi `EXPIRED`. Jika barang langsung diserahkan, fungsi memakai `transition_service_order(...)` untuk menulis status dan audit pada transaksi yang sama.
- `daily_pos_report(...)` menggunakan `payments.paid_at`, `service_orders.created_at`, dan `status_logs.created_at` dalam rentang tengah malam hingga sebelum tengah malam berikutnya di `Asia/Jakarta`. Indeks baru mendukung pemindaian berdasarkan waktu tersebut. Ketiga fungsi hanya tersedia untuk `service_role`.

Untuk proyek Supabase Cloud baru, jalankan `supabase/cloud_setup_all.sql` satu kali di SQL Editor. Berkas ini menjalankan migrasi `0001` sampai `0004` dan memberikan hak `SELECT`, `INSERT`, serta `UPDATE` pada `public.users` kepada `service_role` agar `npm run setup:live` dapat memeriksa tabel dan menyimpan profil staf lewat Data API.
