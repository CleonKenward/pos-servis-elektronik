# 01 — Product Overview & Cakupan MVP

## 1. Tujuan Sistem
Membangun sistem POS (Point of Sale) khusus bengkel/jasa servis alat elektronik yang mencatat penerimaan unit beserta bukti foto kondisi awal, mengelola antrean perbaikan teknisi, mengotomatisasi komunikasi WhatsApp ke customer, menyediakan Web Monitoring progres servis secara real-time, serta mencatat transaksi pembayaran Cash/QRIS.

## 2. Aktor & Hak Akses
| Aktor | Akses Aplikasi | Hak Akses Utama |
| :--- | :--- | :--- |
| **Admin / Kasir** | Login di PWA (`/admin`) | Input penerimaan barang + foto kondisi awal, lihat semua antrean, ubah konfirmasi harga secara manual jika customer membalas via chat WA, proses pembayaran Cash / verifikasi QRIS, tutup tiket (`SUDAH_DIAMBIL`), lihat rekap omzet harian. |
| **Teknisi** | Login di PWA (`/technician`) | Lihat antrean unit, terima notifikasi real-time saat customer ACC/Batal, ubah status ke `PENGECEKAN`, input diagnosa & estimasi harga (`PEMBAHASAN_HARGA`), ubah ke `DALAM_PENGERJAAN`, `SELESAI`, atau `PENGEMBALIAN` (rakit ulang jika batal). |
| **Customer** | Tanpa Login (`/track/[token]`) | Buka link unik dari WA, melihat foto kondisi awal, memantau timeline progres servis, klik tombol **Setuju Servis** atau **Batalkan**, melihat tenggat pengambilan, dan membayar via QRIS saat status `SELESAI`. |
| **System (Cron)** | Internal (`CRON_SECRET`) | Mengirim WA pengingat otomatis (H+2 harga, H+4 ambil) dan mengubah status otomatis (`BATAL` pada H+3 tanpa respons, `KEDALUWARSA` jika lewat H+5 hari kerja). |

## 3. Alur Bisnis End-to-End
1. Customer membawa alat elektronik ke toko. Admin menginput data customer, detail unit, keluhan awal, kelengkapan, dan memotret 1–3 foto kondisi awal -> Status `BELUM_DIKERJAKAN` -> WA bukti terima + link tracking terkirim.
2. Teknisi mengambil unit untuk diperiksa -> Status `PENGECEKAN`.
3. Teknisi menginput diagnosa kerusakan dan biaya perbaikan -> Status `PEMBAHASAN_HARGA` -> WA rincian biaya + link konfirmasi terkirim.
4. Customer mengonfirmasi **Setuju** atau **Batal** lewat Web Tracking (atau lewat chat WA yang diinput manual oleh Admin/Teknisi). Jika tidak ada respons, sistem mengirim pengingat di H+2 dan otomatis `BATAL` di H+3.
5. **Jika Disetujui**: Teknisi mendapat notifikasi real-time -> mengerjakan perbaikan (`DALAM_PENGERJAAN`) -> selesai (`SELESAI`) -> sistem hitung tenggat 5 hari kerja (skip Minggu), kirim WA siap diambil + tagihan/QRIS.
6. **Jika Batal**: Teknisi mendapat notifikasi real-time -> merakit ulang unit -> selesai dirakit (`PENGEMBALIAN`) -> sistem hitung tenggat 5 hari kerja (skip Minggu), kirim WA instruksi ambil barang kembali.
7. **Pengambilan & Pembayaran**: Customer mengambil barang & melunasi (Cash atau QRIS) -> Status `SUDAH_DIAMBIL` -> WA struk lunas digital terkirim.
8. **Lewat Batas**: Jika hingga H+4 barang belum diambil, sistem kirim WA pengingat. Jika lewat H+5 hari kerja, status otomatis berubah menjadi `KEDALUWARSA`.

## 4. Batas Cakupan MVP (In-Scope vs Out-of-Scope)
- **In-Scope (Wajib MVP)**: Siklus penuh 10 status, upload foto terkompresi, Web Tracking responsif, konfirmasi hybrid anti-klik-ganda, script WA Baileys + mock mode, notifikasi real-time teknisi, cron job harian, kasir Cash/QRIS, dan rekap omzet harian.
- **Out-of-Scope (Fase Pasca-MVP)**: Laporan laba rugi bulanan kompleks, manajemen stok sparepart/gudang, multi-cabang, dan migrasi ke WhatsApp Business Cloud API resmi Meta.