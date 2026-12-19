# 07 — Implementation Plan (Checklist Fase 1–6)

Codex wajib mengerjakan satu fase secara tuntas, memastikan test lulus, lalu mencentang (`[x]`) setiap item yang selesai.

## Phase 1 — Fondasi Monorepo, PWA, Auth & Database
- [x] Inisialisasi monorepo (`apps/web` dengan Next.js App Router + TypeScript + Tailwind + shadcn/ui, serta folder `services/wa-bot` dengan Node.js + TypeScript).
- [x] Konfigurasi PWA dasar (`manifest.webmanifest`, metadata viewport mobile, ikon placeholder).
- [x] Buat file migrasi SQL `supabase/migrations/0001_init.sql` (6 tabel + index sesuai `docs/03-database-schema.md`) dan file `supabase/seed.sql` (1 Admin, 1 Teknisi, 2 contoh order).
- [x] Setup Supabase client (browser & server), helper autentikasi, halaman `/login`, dan middleware proteksi role (`ADMIN` vs `TECHNICIAN`).
- [x] Buat template `.env.example` untuk `apps/web` dan `services/wa-bot`.

## Phase 2 — State Machine, API Inti, Atomic Update & Unit Test
- [x] Buat helper `normalizePhoneWa()`, `generateTicketCode()`, `generateTrackingToken()`, dan `addWorkingDaysSkipSunday()` (WIB).
- [x] Buat validator transisi status (State Machine) sesuai `docs/02-state-machine-rules.md`.
- [x] Bangun API `POST /api/orders`, `GET /api/orders`, `GET /api/orders/[id]`, `POST /api/orders/[id]/quote`, `PATCH /api/orders/[id]/status`.
- [x] Bangun API publik `GET /api/track/[token]` dan `POST /api/track/[token]/confirm` dengan proteksi **Atomic Update** (`409 Conflict`).
- [x] Tulis unit test Vitest untuk:
  - [x] `addWorkingDaysSkipSunday()` (kasus mulai Jumat, Sabtu, dan melewati 1–2 hari Minggu).
  - [x] Validasi transisi status valid vs tidak valid.
  - [x] Skenario *double confirmation* (`WEB` vs `MANUAL_WA`) menghasilkan `409 Conflict`.

## Phase 3 — Script WA Bot Mandiri (Baileys), Adapter, Realtime & Cron Job
- [x] Bangun `services/wa-bot`: koneksi `@whiskeysockets/baileys`, penyimpanan sesi `auth_info/`, QR terminal, auto-reconnect, queue pengiriman berjeda 2–4 detik, dan Express API (`GET /health`, `POST /send` dengan `x-api-key`).
- [x] Bangun `WhatsAppProvider` di `apps/web` (`MockWhatsAppProvider` & `BaileysHttpProvider`) serta 7 template pesan WA di `templates.ts`.
- [x] Hubungkan trigger kirim WA otomatis pada event order (`BELUM_DIKERJAKAN`, `PEMBAHASAN_HARGA`, `SELESAI`, `PENGEMBALIAN`, `SUDAH_DIAMBIL`).
- [x] Bangun endpoint `POST /api/cron/daily` (dilindungi `CRON_SECRET`) untuk H+2, H+3, H+4, H+5 beserta unit test logika cron-nya.
- [x] Pasang `node-cron` pukul 09.00 WIB di `services/wa-bot` untuk memanggil `/api/cron/daily`.

## Phase 4 — Aplikasi HP Admin & Teknisi + Kompresi Foto
- [x] Bangun helper kompresi gambar client-side (`browser-image-compression`, max 1080px, `< 300 KB`) dan uploader ke Supabase Storage `order-photos`.
- [x] Bangun UI Admin: Dashboard antrean + filter status + pencarian, Form Terima Barang dengan kamera HP, dan halaman Detail Order (termasuk tombol konfirmasi Manual WA).
- [x] Bangun UI Teknisi: Antrean kerja terfilter, halaman Detail Teknisi + Form Diagnosa & Harga + tombol progres status.
- [x] Integrasikan **Supabase Realtime** di layar Teknisi agar muncul toast + suara notifikasi seketika saat order berstatus `DISETUJUI` atau `BATAL`.

## Phase 5 — Web Monitoring / Tracking Customer (`/track/[token]`)
- [x] Bangun halaman publik `/track/[token]` yang responsif mobile-first tanpa login.
- [x] Tampilkan galeri foto kondisi awal (`DROP_OFF`) dengan lightbox sederhana dan timeline vertikal dari `status_logs`.
- [x] Bangun tombol **Setuju Servis** & **Batalkan** dengan modal konfirmasi dan auto-refresh saat sukses atau terkena `409 Conflict`.
- [x] Tampilkan informasi tenggat pengambilan 5 hari kerja (skip Minggu) beserta disclaimer.

## Phase 6 — Modul Kasir POS (Cash & QRIS) & Rekap Omzet
- [x] Bangun endpoint `POST /api/orders/[id]/payments`, `POST /api/track/[token]/qris-proof`, dan `GET /api/reports/daily`.
- [x] Tambahkan panel bayar QRIS Statis + upload bukti bayar (terkompresi) di Web Tracking saat status `SELESAI`.
- [x] Bangun panel Kasir POS di halaman Detail Order Admin (bayar Cash, verifikasi bukti QRIS, tombol Selesai & Ambil -> kirim WA struk digital).
- [x] Bangun halaman Rekap Omzet Harian (`/admin/reports`).
- [x] Lakukan pengujian end-to-end 1 siklus penuh (Input Admin -> Cek Teknisi -> Harga -> ACC Web -> Selesai -> Bayar -> Struk WA).

## Penyempurnaan Antarmuka Mobile
- [x] Terapkan palet warna dan logo pada login, header, dan ikon PWA. Tambahkan navigasi bawah yang mengikuti area aman layar HP.
- [x] Tata ulang antrean Admin dan Teknisi, formulir penerimaan, detail tiket, kasir, serta rekap omzet agar nyaman dipakai di layar kecil.
- [x] Prioritaskan status dan tindakan pelanggan di Web Tracking, termasuk dialog persetujuan, pembayaran QRIS, riwayat, dan galeri foto.
- [x] Verifikasi tampilan di browser desktop dan pada lebar layar HP 320–390 px menggunakan data sintetis.
- [x] Beri warna pada header staf dan tracking, tambahkan indikator kelengkapan dan pintasan di Terima Barang, serta tambahkan pintasan tanggal, komposisi omzet, dan filter metode di Rekap.
