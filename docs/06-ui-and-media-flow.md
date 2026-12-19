# 06 — UI/UX PWA, Web Monitoring & Pipeline Kompresi Foto

## 1. Konfigurasi PWA (`apps/web`)
- Sediakan `public/manifest.webmanifest` dengan `display: "standalone"`, nama aplikasi, warna tema, dan ikon `192x192` serta `512x512`.
- Gunakan logo kabel berbentuk S di login, header, dan ikon PWA. Warna tema utama `#0C3B2E`, aksen `#FFBA00`, dan warna pendukung `#6D9773` dan `#BB8A52`.
- Header staf dan pelanggan memakai gradasi hijau tua dengan garis aksen kuning. Navigasi staf menandai halaman aktif dengan warna aksen di HP dan hijau tua di desktop.
- Rancang halaman staf **mobile-first** dengan kontrol utama minimal `44px` dan navigasi bawah yang mengikuti area aman layar. Pada layar desktop, gunakan navigasi samping.

## 2. Halaman Login & Routing Staf
- `/login`: Login email & password via Supabase Auth. Redirect otomatis berdasarkan `users.role`:
  - `ADMIN` -> `/admin`
  - `TECHNICIAN` -> `/technician`

## 3. Layar Admin / Kasir (`/admin`)
1. **Dashboard Antrean (`/admin`)**:
   - Ringkasan yang bisa diketuk untuk menampilkan semua tiket, tiket yang menunggu jawaban harga, dan servis selesai. Pemilih status menampilkan seluruh status servis.
   - Kolom pencarian berdasarkan kode tiket, nama customer, atau nomor WA.
   - Indikator status WA Bot (`Online` / `Offline`) di header.
2. **Form Terima Barang (`/admin/orders/new`)**:
   - Tampilkan indikator kelengkapan dan pintasan ke bagian pelanggan, barang, dan foto. Sediakan pilihan cepat untuk mengisi kelengkapan umum yang bisa diedit.
   - Input: Nama Customer, No. WA (auto-hint format `08...` / `628...`), Merek/Tipe Alat, Keluhan Awal, Kelengkapan.
   - Input Kamera/Galeri: `<input type="file" accept="image/*" capture="environment" multiple />` (maksimal 3 foto kondisi awal).
   - Preview foto + indikator ukuran sebelum & sesudah kompresi.
   - Setelah submit sukses: tampilkan kartu ringkasan tiket + tombol cepat "Salin Link Tracking".
3. **Detail Order & Kasir (`/admin/orders/[id]`)**:
   - Galeri foto kondisi awal, timeline `status_logs`, tombol ubah status manual (termasuk tombol **Setuju (Manual WA)** & **Batal (Manual WA)** saat status `PEMBAHASAN_HARGA`).
   - Panel **Kasir POS** saat status `SELESAI` atau `PENGEMBALIAN`:
     - Jika `SELESAI`: pilihan bayar **Tunai (Cash)** atau **Verifikasi Bukti QRIS** (jika customer sudah upload bukti), dengan tombol untuk mencatat pelunasan saja atau **"Tandai Lunas & Sudah Diambil"**.
     - Jika `PENGEMBALIAN`: tombol **"Konfirmasi Barang Sudah Diambil Kembali"** (tanpa biaya).
4. **Rekap Omzet Harian (`/admin/reports`)**:
   - Date picker dengan default hari ini WIB, ringkasan Total Cash, Total QRIS, Total Omzet, jumlah order masuk/selesai/diambil, dan tabel transaksi lunas.
   - Sediakan pintasan Hari ini, Kemarin, dan panah antarhari. Visualisasikan proporsi omzet Tunai dan QRIS dari total harian, dan izinkan filter metode pada daftar transaksi lunas.

## 4. Layar Teknisi (`/technician`)
1. **Antrean Kerja (`/technician`)**:
   - Ringkasan antrean kerja dengan filter cepat untuk servis yang disetujui dan sedang dikerjakan. Pemilih status mencakup `BELUM_DIKERJAKAN`, `PENGECEKAN`, `DISETUJUI` (prioritas tinggi), `DALAM_PENGERJAAN`, dan `BATAL` (perlu dirakit ulang).
   - Notifikasi real-time (toast + bunyi) setiap kali ada order berubah ke `DISETUJUI` atau `BATAL`.
2. **Detail & Aksi Teknisi (`/technician/orders/[id]`)**:
   - Lihat foto kondisi awal & keluhan.
   - Tombol aksi kontekstual sesuai status saat ini:
     - `BELUM_DIKERJAKAN` -> **"Mulai Pengecekan"** (`PENGECEKAN`).
     - `PENGECEKAN` -> Form input **Diagnosa Kerusakan** & **Estimasi Harga (Rp)** -> **"Kirim Harga ke Customer"** (`PEMBAHASAN_HARGA`).
     - `DISETUJUI` -> **"Mulai Pengerjaan"** (`DALAM_PENGERJAAN`).
     - `DALAM_PENGERJAAN` -> **"Tandai Selesai (Siap Diambil)"** (`SELESAI`).
     - `BATAL` -> **"Selesai Rakit Ulang (Siap Diambil)"** (`PENGEMBALIAN`).

## 5. Web Monitoring Customer (`/track/[token]`)
- Tanpa login, loading ringan di browser HP.
- **Bagian Header**: Nama Toko, Kode Tiket, Nama Unit, Badge Status Aktif yang jelas.
- **Kartu Aksi Dinamis**:
  - Jika `status === 'PEMBAHASAN_HARGA'`: Tampilkan rincian diagnosa, estimasi biaya, dan dua tombol tegas: **Setuju Servis** (hijau) & **Batalkan** (merah) dengan dialog konfirmasi. Begitu diklik (atau jika menerima error `409`), kunci tombol dan tampilkan status terbaru.
  - Jika `status === 'SELESAI'`: Tampilkan tagihan, tanggal `pickup_deadline`, disclaimer 5 hari kerja, dan panel **Bayar via QRIS**. Tampilkan QRIS toko dan form bukti sebelum unggah, **"Menunggu Verifikasi Kasir"** setelah bukti dikirim, dan badge **"LUNAS"** setelah pembayaran disahkan. Badge tetap terlihat saat barang sudah diambil.
  - Jika `status === 'PENGEMBALIAN'`: Tampilkan instruksi ambil barang kembali + `pickup_deadline`.
  - Jika `status === 'KEDALUWARSA'`: Tampilkan banner informasi batas waktu pengambilan telah terlewati.
- **Timeline Progres** menampilkan waktu dan status dari `status_logs` dalam daftar vertikal. Detail staf memuat catatan audit.
- **Galeri Kondisi Awal**: Thumbnail foto `DROP_OFF` yang bisa diklik untuk diperbesar.

## 6. Pipeline Kompresi & Upload Foto Client-Side
Implementasikan helper di `apps/web/src/lib/media/compressImage.ts` menggunakan `browser-image-compression`:
1. Opsi kompresi:
   - `maxWidthOrHeight: 1080`
   - `maxSizeMB: 0.28` (target pasti `< 300 KB`)
   - `fileType: 'image/webp'` (fallback ke `image/jpeg` jika browser tidak mendukung WebP)
   - `initialQuality: 0.75`
   - `useWebWorker: true`
2. Upload hasil kompresi langsung ke Supabase Storage bucket `order-photos` dengan path:
   `orders/{ticket_code}/{timestamp}_{index}.webp`
   Gunakan ekstensi `.jpg` untuk hasil fallback JPEG. Ambil kode tiket dari `POST /api/orders/photo-ticket` sebelum mulai upload.
3. Kirim array URL publik hasil upload bersama `uploadTicket` pada payload `POST /api/orders`.
4. Untuk bukti QRIS, pakai helper kompresi yang sama dan kirim file ke `POST /api/track/[token]/qris-proof` untuk disimpan oleh server di bucket privat `qris-proofs`.
