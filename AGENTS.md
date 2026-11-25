# AGENTS.md — Panduan Utama Proyek POS Jasa Servis Elektronik

## 1. Gambaran Proyek

Aplikasi POS (Point of Sale) khusus jasa servis alat elektronik yang menggabungkan:

1. **PWA Staf (`apps/web`)**: Dapat di-install ke layar utama HP Admin/Kasir dan Teknisi (akses kamera untuk foto kondisi barang + notifikasi real-time).
2. **Web Monitoring Customer (`apps/web`)**: Halaman publik `/track/[token]` tanpa login untuk memantau progres servis, menyetujui/membatalkan harga, dan melakukan pembayaran QRIS.
3. **Script WA Mandiri (`services/wa-bot`)**: Microservice Node.js berbasis `@whiskeysockets/baileys` untuk mengirim pesan WA otomatis sekaligus menjalankan cron trigger harian pukul 09.00 WIB.

## 2. Tech Stack Terkunci

- **Frontend & Backend Web (`apps/web`)**: Next.js (App Router), TypeScript (strict mode), Tailwind CSS, shadcn/ui, PWA (`manifest.webmanifest`).
- **Database, Auth, Storage, Realtime**: Supabase (PostgreSQL, Supabase Auth, Supabase Storage, Supabase Realtime).
- **Kompresi Gambar Client-Side**: `browser-image-compression`.
- **Script WA & Cron (`services/wa-bot`)**: Node.js, TypeScript, Express, `@whiskeysockets/baileys`, `node-cron`, `qrcode-terminal`.
- **Testing**: Vitest (unit test logika tanggal, state machine, dan atomic update).

## 3. Referensi Dokumentasi (Single Source of Truth)

Selalu baca file relevan di folder `docs/` sebelum menulis kode:

- `docs/01-product-overview.md`: Alur bisnis, peran pengguna, batas MVP.
- `docs/02-state-machine-rules.md`: 10 status, transisi valid, aturan 3 hari & 5 hari kerja (skip Minggu), atomic update.
- `docs/03-database-schema.md`: Skema SQL 6 tabel, relasi, index, dan format data.
- `docs/04-api-contracts.md`: Kontrak endpoint REST API, payload, dan kode error.
- `docs/05-integrations-and-cron.md`: Spesifikasi Baileys WA Bot, template pesan WA, QRIS, Realtime, dan Cron Job.
- `docs/06-ui-and-media-flow.md`: Spesifikasi layar HP Admin, Teknisi, Web Tracking, dan kompresi foto.
- `docs/07-implementation-plan.md`: Checklist eksekusi bertahap (Phase 1–6).

## 4. Aturan Keras & Larangan (NON-NEGOTIABLE)

1. **DILARANG pakai ID berurutan di URL publik**: Halaman tracking wajib menggunakan `/track/[tracking_token]` (string acak/UUID minimal 32 karakter), bukan `/track/1`.
2. **WAJIB Atomic Update pada Konfirmasi Harga**: Perubahan status dari `PEMBAHASAN_HARGA` ke `DISETUJUI` atau `BATAL` (baik dari Web Tracking maupun manual WA oleh Admin/Teknisi) WAJIB memfilter `WHERE id = $1 AND status = 'PEMBAHASAN_HARGA'`. Jika affected rows = 0, kembalikan HTTP `409 Conflict`.
3. **WAJIB Audit Log**: Setiap perpindahan status wajib menulis satu baris baru ke tabel `status_logs` dalam transaksi yang sama.
4. **WAJIB Skip Hari Minggu**: Semua perhitungan tenggat (3 hari konfirmasi harga dan 5 hari kerja pengambilan barang) wajib melewati hari Minggu (`day === 0`) menggunakan helper terpusat `addWorkingDaysSkipSunday()`.
5. **WAJIB Kompresi Foto di HP**: Foto barang wajib dikompres di sisi klien (max lebar/tinggi 1080px, WebP/JPEG kualitas 75%, ukuran `< 300 KB`) sebelum di-upload ke Supabase Storage.
6. **WAJIB Adapter Pattern untuk WA & QRIS**: Gunakan `MockWhatsAppProvider` secara default saat development/testing (`WA_PROVIDER=mock`) agar test tidak mengirim WA sungguhan. Beralih ke `BaileysHttpProvider` (`WA_PROVIDER=baileys`) lewat variabel `.env`.
7. **Format Nomor WA Standar**: Selalu normalisasi nomor telepon ke format `628xxxxxxxxxx` sebelum disimpan ke database atau dikirim ke script WA.

## 5. Standar Kerja Codex

- Kerjakan hanya satu Phase pada satu sesi sesuai instruksi user.
- Jangan mengubah skema database atau aturan status tanpa mengubah dokumen `docs/` terkait.
- Setiap selesai mengerjakan sebuah Phase:
  1. Jalankan typecheck, lint, dan unit test (`npm run typecheck`, `npm run lint`, `npm test`).
  2. Pastikan semua test lulus.
  3. Centang (`[x]`) tugas yang telah selesai di `docs/07-implementation-plan.md`.
