# Panduan infografis expo POS Servis Elektronik

**Format** A3 potret, 297 × 420 mm. **Audiens** Pengunjung expo yang ingin memahami alur servis dalam sekali baca. **Naskah rujukan** [Poster HTML](infografis-expo.html).

## 1. Naskah siap pakai

### Nama dan tagline

**POS Servis Elektronik**  
Dari meja servis sampai barang diambil.

### Masalah dan solusi

| Masalah | Solusi |
| --- | --- |
| Kondisi awal sulit dirujuk | Foto tersimpan bersama tiket |
| Progres ditanya berulang kali | Pelanggan membuka tautan tracking |
| Pelunasan tersebar di catatan | Kasir mencatat pembayaran dan melihat rekap |

### Alur servis

1. **Terima barang.** Admin mencatat keluhan dan foto kondisi awal.
2. **Periksa unit.** Teknisi mencatat diagnosis dan estimasi biaya.
3. **Konfirmasi harga.** Pelanggan setuju atau batal dari tautan tracking.
4. **Serahkan barang.** Teknisi menyiapkan unit. Kasir mencatat pengambilan dan pelunasan bila ada biaya.

### Fitur unggulan

| Ikon | Judul | Naskah |
| --- | --- | --- |
| Kamera | Foto kondisi awal | Foto dikompresi di HP hingga di bawah 300 KB. |
| Ponsel | Tracking tanpa login | Tautan unik menampilkan status dan riwayat servis. |
| Daftar centang | Satu keputusan harga | Sistem mencatat keputusan pertama dari web atau input staf. |
| Bel | Notifikasi servis | Teknisi mendapat kabar keputusan di layar dan pelanggan bisa mendapat pengingat WhatsApp. |
| Uang kertas | Kasir dan rekap harian | Kasir mencatat tunai atau memverifikasi bukti QRIS statis. |

### Teknologi dan demo

**Teknologi**  
Next.js · TypeScript · Supabase  
PostgreSQL · WhatsApp via Baileys  
**10 status servis dengan riwayat perubahan.**

**Demo aplikasi**  
[Tempat QR demo]  
[Nama tim atau pembuat]  
[Program studi · Institusi]

## 2. Tata letak Canva atau Figma

Buat kanvas A3 potret dengan area aman sekitar 13 mm dari tepi. Susun lima bagian dari atas ke bawah. Uji versi cetak pada skala 100% agar nama, judul bagian, dan empat langkah bisa dipindai dari jarak 1–2 meter.

| Bagian | Susunan visual |
| --- | --- |
| Judul | Bidang hijau gelap melintang. Tempatkan nama dua baris dan tagline di kiri. Tempatkan ilustrasi perangkat servis dan lini masa di layar ponsel di kanan. |
| Masalah dan solusi | Tiga kartu sejajar. Letakkan masalah di baris atas. Cetak solusi lebih tebal di bawah dengan panah kecil. |
| Alur servis | Empat kartu dalam satu baris di atas bidang hijau muda. Gunakan angka 1–4, judul pendek, dan panah penghubung. |
| Fitur unggulan | Tiga kartu pada baris pertama dan dua pada baris kedua. Letakkan ikon garis di sisi kiri dan beri ruang untuk judul serta satu kalimat. |
| Teknologi dan demo | Bidang hijau gelap. Susun teknologi dan pencapaian teknis di kiri. Sisakan kotak putih sekitar 29 × 29 mm untuk kode QR di kanan dengan identitas tim di sebelahnya. |

- **Tipografi.** Gunakan Segoe UI atau Arial. Mulai dari sekitar 50 pt untuk nama, 21–22 pt untuk judul bagian, 15–16 pt untuk judul kartu, dan 13–14 pt untuk isi utama. Gunakan cetak tebal untuk memandu urutan baca.
- **Warna.** Gunakan latar krem `#F6F8F0`, hijau gelap `#103B32` untuk bidang judul dan bagian bawah, hijau muda `#DBF0E5` untuk alur, serta kuning `#F3CE77` untuk sorotan teknis. Pakai teks gelap `#132D28` pada latar terang dan putih pada latar hijau gelap.
- **Ilustrasi dan ikon.** Pakai ikon garis dengan gaya seragam. Sisakan ruang kosong di sekitar judul dan kode QR. Ilustrasi di bagian atas menggambarkan konsep, sehingga dapat dipakai tanpa cuplikan data pelanggan.

## 3. Persiapan ekspor dan demo

1. Isi identitas tim yang sudah disetujui. Ganti kotak QR dengan tautan demo yang boleh diakses publik dan menggunakan data contoh. Pertahankan bidang putih di sekeliling kode.
2. Dari HTML, pilih **A3**, **Potret**, **Skala 100%**, dan **Margin tidak ada**. Aktifkan grafik latar, nonaktifkan header dan footer browser, lalu simpan sebagai PDF. Dari Canva atau Figma, pilih PDF untuk cetak. Jika perlu PNG pada 300 dpi, pakai kanvas sekitar **3508 × 4961 piksel**.
3. Periksa pratinjau satu halaman dan pindai QR dari hasil cetak sebelum dipasang. Pastikan judul, empat langkah, dan teks pada bagian demo terbaca.

## 4. Dasar klaim pada poster

- Nama berasal dari judul aplikasi dan manifest. [Metadata](../../apps/web/src/app/layout.tsx) · [Manifest](../../apps/web/public/manifest.webmanifest)
- Ukuran foto ditetapkan di browser, data tracking diperoleh melalui token, dan keputusan harga bersyarat dicatat dalam transaksi basis data. [Kompresi foto](../../apps/web/src/lib/media/compressImage.ts) · [Kueri tracking](../../apps/web/src/lib/orders/queries.ts) · [Migrasi alur servis](../../supabase/migrations/0002_order_workflow.sql)
- Notifikasi keputusan tampil di aplikasi Teknisi. Pengingat pelanggan dijalankan oleh cron dan bergantung pada penyedia WhatsApp yang dikonfigurasi. [Realtime teknisi](../../apps/web/src/components/staff/realtime.tsx) · [Cron harian](../../apps/web/src/lib/cron/daily.ts) · [Adapter WhatsApp](../../apps/web/src/lib/whatsapp/index.ts)
- Metode pembayaran dan rekap diambil dari modul POS. Sepuluh status dan riwayat perubahan berasal dari aturan status serta transaksi PostgreSQL. [QRIS statis](../../apps/web/src/lib/payments/provider.ts) · [Migrasi POS](../../supabase/migrations/0004_pos_payments.sql) · [Aturan status](../../apps/web/src/lib/orders/state-machine.ts) · [Migrasi alur servis](../../supabase/migrations/0002_order_workflow.sql)
