# Laporan Aplikasi POS Servis Elektronik

Audit repositori lokal · 2 Desember 2026

## BAB 1 · PENDAHULUAN

### 1.1 Latar Belakang

Dalam layanan servis elektronik, penerimaan unit, pengecekan, persetujuan biaya, pembayaran, dan pengambilan biasanya terjadi pada waktu yang berbeda. Informasi yang dibutuhkan pun berpindah antara kasir, teknisi, dan pelanggan. Jika foto kondisi awal, keputusan pelanggan, dan bukti pembayaran tersimpan di tempat terpisah, staf perlu mencocokkan kembali informasi tersebut sebelum melanjutkan servis atau menyerahkan unit. Pelanggan juga perlu mengetahui kapan tindakan mereka diperlukan, terutama saat estimasi biaya tersedia atau unit siap diambil.

POS Servis Elektronik menghubungkan tahapan tersebut dengan satu tiket servis. Staf memakai antarmuka yang sesuai dengan tugasnya, sedangkan pelanggan memperoleh tautan untuk memeriksa progres dan menanggapi penawaran. Nama aplikasi mengikuti metadata dan manifest dalam repositori. Konteks ini berasal dari kebutuhan yang dirumuskan dalam dokumen proyek. Audit ini tidak mengukur frekuensi masalah di toko. [Gambaran produk](../01-product-overview.md) · [Metadata aplikasi](../../apps/web/src/app/layout.tsx) · [Manifest](../../apps/web/public/manifest.webmanifest)

### 1.2 Rumusan Masalah

1. Bagaimana staf mencatat kondisi unit dan menelusuri penanganannya dari penerimaan hingga penyerahan kembali?
2. Bagaimana pelanggan memperoleh informasi progres dan menyampaikan keputusan biaya, termasuk ketika keputusan yang sama dicatat hampir bersamaan melalui web dan oleh staf?
3. Bagaimana sistem mengingatkan pelanggan dan menerapkan tenggat pengambilan serta konfirmasi biaya menurut kalender kerja toko?
4. Bagaimana kasir mencatat pelunasan tunai atau memverifikasi pembayaran QRIS, mengendalikan penyerahan unit, dan merangkum penerimaan harian?

[Gambaran produk](../01-product-overview.md) · [Aturan transisi dan tenggat](../02-state-machine-rules.md)

### 1.3 Tujuan dan Manfaat

Tujuan teknis sistem adalah menyimpan riwayat servis yang dapat ditelusuri, mengendalikan perubahan status menurut peran, dan menjaga konsistensi konfirmasi serta pelunasan ketika ada permintaan yang bersamaan. Tujuan operasionalnya adalah memusatkan data unit, keputusan biaya, dan pembayaran pada tiket yang digunakan bersama selama proses servis. [Aturan transisi](../../apps/web/src/lib/orders/state-machine.ts) · [Transaksi order](../../supabase/migrations/0002_order_workflow.sql) · [Transaksi POS](../../supabase/migrations/0004_pos_payments.sql)

Admin dan kasir dapat mendokumentasikan penerimaan, melihat status tiket, dan merekap transaksi. Teknisi dapat memakai foto dan keluhan awal untuk pengecekan, mencatat diagnosis, serta mengetahui keputusan pelanggan melalui pemberitahuan di antarmuka kerja. Pelanggan dapat melihat foto, progres, dan tenggat dari satu tautan serta menanggapi penawaran tanpa membuat akun. Manfaat ini dijelaskan berdasarkan alur yang tersedia dalam aplikasi. [Komponen staf](../../apps/web/src/components/staff) · [Antarmuka tracking](<../../apps/web/src/app/track/[token]/tracking-view.tsx>) · [Tampilan rekap](../../apps/web/src/app/admin/reports/report-view.tsx)

### 1.4 Ruang Lingkup dan Batasan Sistem

Cakupan implementasi meliputi login staf, penerimaan dengan satu sampai tiga foto, antrean teknisi, sepuluh status servis, pelacakan publik berbasis token, penawaran dan keputusan biaya, pemberitahuan WhatsApp, pengingat harian, pelunasan tunai atau QRIS statis, serta rekap kasir per tanggal WIB. Manifest dan ikon menyediakan dasar penggunaan dalam mode `standalone` pada peramban yang mendukung. Repositori tidak memuat service worker, alur offline, Web Push, integrasi gateway QRIS dinamis, atau pemrosesan otomatis balasan WhatsApp. Manajemen stok suku cadang, operasi multi-cabang, serta laporan laba rugi bulanan juga berada di luar cakupan produk. [Gambaran produk](../01-product-overview.md) · [Struktur web](../../apps/web/src/app) · [Manifest](../../apps/web/public/manifest.webmanifest) · [Provider pembayaran](../../apps/web/src/lib/payments/provider.ts) · [Bot WhatsApp](../../services/wa-bot/src)

Pemilik proyek menyatakan aplikasi telah berjalan dengan baik. Laporan ini menilai kode, konfigurasi contoh, migrasi, dan pengujian yang tersimpan di repositori. Kondisi deployment, database aktif, keterkiriman WhatsApp, pemicu jadwal di lingkungan berjalan, dan keberhasilan instalasi di HP berada di luar verifikasi audit. Pemeriksaan awal menggunakan `HEAD` `544b674` dan pohon kerja yang sudah berisi enam berkas terlacak dengan perubahan serta lima berkas belum terlacak. Pembacaan mengikuti versi lokal tersebut. Tidak ada skenario pengujian aplikasi yang dijalankan dalam audit. [Panduan operasional](../08-operations-runbook.md) · [Rencana implementasi](../07-implementation-plan.md)

## BAB 2 · PEMBAHASAN

### 2.1 Gambaran Umum dan Arsitektur Sistem

Repositori berbentuk monorepo npm. Workspace `apps/web` menjalankan antarmuka React, halaman Next.js App Router, server actions untuk login dan keluar, serta endpoint API. Workspace `services/wa-bot` menjalankan koneksi WhatsApp, server HTTP internal, dan penjadwal harian. Folder `supabase/` memuat migrasi, seed lokal, dan skrip SQL penyiapan cloud. Folder `scripts/` memuat skrip persiapan bucket dan akun staf untuk lingkungan yang dikonfigurasi. Folder `docs/` memuat spesifikasi dan panduan operasional. [Manifest workspace](../../package.json) · [Server action](../../apps/web/src/app/actions.ts) · [Entrypoint bot](../../services/wa-bot/src/index.ts) · [Migrasi](../../supabase/migrations) · [Penyiapan Supabase](../../scripts/setup-live-supabase.ts)

1. **Antarmuka dan sesi.** Staf masuk melalui `/login` dengan email dan kata sandi Supabase Auth. Profil `public.users` menentukan tujuan `/admin` atau `/technician`. Proxy Next.js memeriksa akses halaman staf dan memperbarui kuki sesi. Endpoint staf juga memeriksa sesi dan peran. Pelanggan membuka `/track/[token]` tanpa login. [Login](../../apps/web/src/app/actions.ts) · [Proxy](../../apps/web/src/proxy.ts) · [Autorisasi API](../../apps/web/src/lib/orders/http.ts) · [Halaman publik](<../../apps/web/src/app/track/[token]/page.tsx>)
2. **Penyimpanan dan pemrosesan.** API membaca data dan mengakses RPC PostgreSQL melalui klien Supabase berhak server. Peramban staf memakai sesi sendiri untuk mengunggah foto kondisi awal setelah kompresi, sedangkan API menangani unggahan bukti QRIS. Supabase Realtime menyediakan event perubahan ke layar teknisi. [Klien server](../../apps/web/src/lib/supabase/admin.ts) · [Mutasi order](../../apps/web/src/lib/orders/mutations.ts) · [Unggah foto](../../apps/web/src/lib/media/uploadOrderPhoto.ts) · [Unggah bukti QRIS](../../apps/web/src/lib/payments/proofs.ts) · [Realtime](../../apps/web/src/components/staff/realtime.tsx)
3. **Komunikasi dan otomasi.** Web memilih provider WhatsApp sesuai konfigurasi. Provider Baileys mengirim permintaan HTTP ke proses bot terpisah. Pada arah sebaliknya, penjadwal di bot memanggil endpoint web untuk mengevaluasi tenggat. Panduan menerangkan pengoperasian web di Vercel dan akses bot melalui Cloudflare Tunnel. Skrip penyiapan dapat memeriksa tabel serta membuat atau menyesuaikan bucket dan akun staf, sehingga penggunaannya merupakan pekerjaan operasional di luar audit. [Provider WhatsApp](../../apps/web/src/lib/whatsapp/index.ts) · [Pemicu cron](../../services/wa-bot/src/cron.ts) · [Panduan operasional](../08-operations-runbook.md) · [Skrip persiapan](../../scripts/setup-live-supabase.ts)

### 2.2 Teknologi yang Digunakan

Versi paket mengikuti `package-lock.json` yang dibaca saat audit. Syarat Node.js mengikuti `engines` pada manifest root. Versi layanan Supabase yang sedang berjalan tidak diperiksa. [Lockfile](../../package-lock.json) · [Manifest root](../../package.json) · [Manifest web](../../apps/web/package.json) · [Manifest bot](../../services/wa-bot/package.json)

| Komponen | Teknologi atau library | Peran dan fungsi |
| --- | --- | --- |
| Runtime dan workspace | Node.js `>=22.13.0`, npm workspaces | Menjalankan web, bot, dan skrip penyiapan melalui paket terpisah dalam satu repositori. |
| Web dan API | Next.js `16.4.6`, React dan React DOM `19.3.1` | Halaman App Router, antarmuka interaktif, server actions, dan penanganan endpoint HTTP. |
| Tipe dan antarmuka | TypeScript `5.9.3`, Tailwind CSS `3.4.19` | TypeScript mode ketat pada web dan bot. Web memadukan utilitas Tailwind dan CSS global dengan komponen lokal. |
| Akses data dan sesi | Supabase PostgreSQL, Auth, Storage, Realtime, `@supabase/supabase-js` `2.119.2`, `@supabase/ssr` `0.8.0` | Menyimpan data dan objek, mengelola sesi, memanggil RPC, dan berlangganan perubahan data. |
| Media | `browser-image-compression` `2.0.2` | Mengompres foto kondisi awal dan bukti pembayaran di peramban. |
| Layanan WhatsApp | Baileys `7.0.0-rc14`, Express `5.3.0`, `qrcode-terminal` `0.12.0` | Menghubungkan sesi WhatsApp, menerima permintaan lewat HTTP, dan menampilkan QR penyambungan sesi di terminal. |
| Penjadwal | `node-cron` `4.6.0` | Memicu pemeriksaan harian pada pukul 09.00 WIB ketika proses bot aktif. |
| Pengujian | Vitest `4.1.12`, PGlite `0.6.0` | Menjalankan pengujian TypeScript dan menyediakan database PostgreSQL lokal tertanam untuk pengujian SQL. |

Struktur antarmuka mengikuti konfigurasi shadcn/ui dengan komponen React lokal. Manifest mengatur tampilan `standalone` serta ikon 192 dan 512 piksel. Root menyediakan perintah build, typecheck, lint, dan test. Pemeriksaan lint menggunakan ESLint `9.39.5`, sedangkan perintah test root mengarah ke workspace web. [Konfigurasi komponen](../../apps/web/components.json) · [Komponen tombol](../../apps/web/src/components/ui/button.tsx) · [Konfigurasi TypeScript web](../../apps/web/tsconfig.json) · [Konfigurasi TypeScript bot](../../services/wa-bot/tsconfig.json) · [Manifest web](../../apps/web/public/manifest.webmanifest) · [Manifest root](../../package.json) · [Lockfile](../../package-lock.json)

### 2.3 Perancangan Database dan Struktur Data

Skema PostgreSQL mendefinisikan enam tabel inti. `service_orders` menghubungkan identitas pelanggan dan teknisi dengan foto, riwayat status, dan pembayaran. [Migrasi skema awal](../../supabase/migrations/0001_init.sql)

| Tabel | Fungsi dan relasi |
| --- | --- |
| `users` | Profil staf dengan ID yang merujuk ke `auth.users`. Perannya `ADMIN` atau `TECHNICIAN`. |
| `customers` | Identitas pelanggan dengan nomor WhatsApp unik yang dinormalisasi oleh aplikasi. Satu pelanggan dapat memiliki beberapa order. |
| `service_orders` | Tiket, token publik unik, data unit, diagnosis, estimasi, status, sumber persetujuan, tenggat, dan ringkasan pelunasan. Merujuk ke pelanggan dan dapat merujuk ke teknisi. |
| `order_photos` | URL foto yang merujuk ke order dan dapat merujuk ke pengunggah. Alur penerimaan menyimpan tahap `DROP_OFF`. `AFTER_REPAIR` tersedia sebagai nilai skema. |
| `status_logs` | Riwayat status per order dengan waktu, jenis aktor, ID aktor opsional, serta catatan. Timeline pelanggan memakai status dan waktu. |
| `payments` | Rincian nominal, metode `CASH` atau `QRIS`, status `PENDING`, `PAID`, atau `EXPIRED`, bukti, verifikator, dan waktu pelunasan. Merujuk ke order dan dapat merujuk ke staf verifikator. |

RLS diaktifkan pada keenam tabel. Kebijakan baca langsung bagi staf terautentikasi meliputi profil sendiri dan order untuk keperluan antarmuka, termasuk Realtime. Fungsi inti diberikan kepada peran server `service_role`. Foto kondisi awal berada pada bucket publik `order-photos` dengan kebijakan unggah bagi staf. Bukti QRIS berada pada bucket privat `qris-proofs`, dengan batas 299.999 byte dan tipe WebP atau JPEG. URL bukti ditandatangani untuk 15 menit ketika Admin membuka order `SELESAI` yang belum lunas dengan bukti `PENDING`. Indeks mencakup akses berdasarkan status, token, waktu dan tenggat, serta relasi detail. [Kebijakan dan indeks awal](../../supabase/migrations/0001_init.sql) · [Izin RPC order](../../supabase/migrations/0002_order_workflow.sql) · [Bucket dan indeks pembayaran](../../supabase/migrations/0004_pos_payments.sql) · [Penerbitan URL bukti](../../apps/web/src/lib/orders/queries.ts)

Migrasi `0002` menyediakan sequence kode tiket dan RPC pembuatan serta perubahan order. Migrasi `0003` menyiapkan data status lama untuk event Realtime. Migrasi `0004` menambahkan bucket privat serta fungsi submit bukti, pencatatan pelunasan, dan rekap. Berkas SQL untuk penyiapan cloud mencakup keempat migrasi serta hak baca dan tulis profil staf untuk peran server. Konfigurasi lokal memuat seed akun dan order contoh untuk pengembangan. [Workflow SQL](../../supabase/migrations/0002_order_workflow.sql) · [Realtime SQL](../../supabase/migrations/0003_realtime_order_status.sql) · [POS SQL](../../supabase/migrations/0004_pos_payments.sql) · [SQL penyiapan cloud](../../supabase/cloud_setup_all.sql) · [Seed lokal](../../supabase/seed.sql)

### 2.4 Fitur Utama dan Implementasi Cara Kerja

#### 2.4.1 Akses staf dan penerimaan unit

Admin atau kasir membuka antrean, menyaring status, mencari berdasarkan tiket atau data pelanggan, membuat order, memproses pelunasan dan pengambilan, serta membuka rekap. Teknisi memakai antrean kerja dan detail order untuk mengecek unit, mengisi diagnosis serta estimasi, dan mencatat progres atau pengembalian. API mengizinkan Admin dan Teknisi untuk mengirim penawaran dan mencatat keputusan manual. Pada antarmuka, form penawaran ditampilkan bagi Teknisi di status `PENGECEKAN` dan tombol keputusan manual ditampilkan bagi Admin di status `PEMBAHASAN_HARGA`. [Antrean staf](../../apps/web/src/components/staff/queue.tsx) · [Detail staf](../../apps/web/src/components/staff/order-detail.tsx) · [Mutasi order](../../apps/web/src/lib/orders/mutations.ts) · [Aturan peran dan status](../../apps/web/src/lib/orders/state-machine.ts)

Admin mengisi informasi pelanggan dan unit lalu memilih satu sampai tiga foto dari kamera atau galeri. Kompresi berjalan di peramban dengan dimensi maksimum 1080 piksel, kualitas awal 0,75, pilihan WebP dengan JPEG sebagai cadangan, serta hasil di bawah 300.000 byte. Antarmuka memperoleh reservasi kode tiket bertanda tangan yang berlaku satu jam dan terikat pada staf, lalu mengunggah foto ke folder tiket. RPC menyatukan pembaruan data pelanggan berdasarkan nomor WhatsApp, pembuatan order, metadata foto, dan log status pertama. Kode tampil berformat `SRV-YYMM-XXX` dengan nomor urut global dan bulan WIB. Token tautan order baru dihasilkan dari 16 byte acak dalam 32 karakter heksadesimal. API juga mengenali token berformat UUID, termasuk data seed. Setelah penyimpanan, web mencoba mengirim bukti terima melalui provider WhatsApp. [Form penerimaan](../../apps/web/src/components/staff/intake.tsx) · [Kompresi](../../apps/web/src/lib/media/compressImage.ts) · [Reservasi unggah](../../apps/web/src/lib/orders/photo-ticket.ts) · [Pembentuk kode dan token](../../apps/web/src/lib/orders/helpers.ts) · [Pembuatan order](../../apps/web/src/lib/orders/mutations.ts) · [Transaksi SQL](../../supabase/migrations/0002_order_workflow.sql)

#### 2.4.2 Siklus status dan konfirmasi biaya

| Perpindahan | Pemicu yang diizinkan | Perubahan penting |
| --- | --- | --- |
| Order baru → `BELUM_DIKERJAKAN` | Admin | Menyimpan penerimaan, foto awal, dan audit. |
| `BELUM_DIKERJAKAN` → `PENGECEKAN` | Teknisi | Mencatat teknisi yang mulai mengecek. |
| `PENGECEKAN` → `PEMBAHASAN_HARGA` | Admin atau Teknisi | Menyimpan diagnosis, estimasi, dan waktu penawaran. |
| `PEMBAHASAN_HARGA` → `DISETUJUI` | Pelanggan, Admin, atau Teknisi | Mencatat persetujuan dan sumber keputusan. |
| `PEMBAHASAN_HARGA` → `BATAL` | Pelanggan, Admin, Teknisi, atau sistem | Mencatat pembatalan melalui web, secara manual, atau karena tenggat. |
| `DISETUJUI` → `DALAM_PENGERJAAN` | Teknisi | Menandai servis mulai dikerjakan. |
| `DALAM_PENGERJAAN` → `SELESAI` | Teknisi | Mencatat kesiapan unit dan tenggat pengambilan. |
| `BATAL` → `PENGEMBALIAN` | Teknisi | Menandai unit yang dirakit ulang siap dikembalikan dan menetapkan tenggat pengambilan. |
| `SELESAI` atau `PENGEMBALIAN` → `SUDAH_DIAMBIL` | Admin | Menutup tiket ketika unit diserahkan. Dari `SELESAI`, pembayaran harus lunas. |
| `SELESAI` atau `PENGEMBALIAN` → `KEDALUWARSA` | Sistem | Menandai tiket yang masih terbuka setelah tanggal tenggat. |

Matriks TypeScript memvalidasi peran dan transisi. RPC memfilter berdasarkan ID dan status asal yang diharapkan. Khusus `DISETUJUI` dan `BATAL`, baris harus masih berstatus `PEMBAHASAN_HARGA`. Perubahan status dan satu baris audit disimpan dalam transaksi yang sama. Jika pembaruan tidak menemukan baris yang cocok, API mengembalikan HTTP `409 Conflict`. Sumber keputusan disimpan sebagai `WEB`, `MANUAL_WA`, atau `AUTO_TIMEOUT` sesuai aktor. [Matriks status](../../apps/web/src/lib/orders/state-machine.ts) · [Penanganan konflik](../../apps/web/src/lib/orders/mutations.ts) · [Transaksi status dan audit](../../supabase/migrations/0002_order_workflow.sql)

#### 2.4.3 Tracking pelanggan dan notifikasi teknisi

Pelanggan dapat melihat status, timeline, foto awal, serta penawaran atau tenggat sesuai statusnya. API memilih kolom publik tanpa menyertakan identitas pelanggan, ID internal order, maupun URL bukti QRIS. Tombol **Setuju Servis** dan **Batalkan** tersedia dalam tahap penawaran. Setelah konfirmasi berhasil atau menghasilkan `409`, antarmuka mengunci tombol dan memuat ulang data. Halaman menggunakan permintaan HTTP saat dibuka, sesudah tindakan tertentu, dan saat pelanggan menekan **Perbarui Status Pembayaran**. Pelanggan dapat memuat ulang halaman untuk melihat progres terbaru. [Proyeksi tracking](../../apps/web/src/lib/orders/queries.ts) · [Antarmuka tracking](<../../apps/web/src/app/track/[token]/tracking-view.tsx>)

Supabase Realtime digunakan pada antarmuka Teknisi. Event `INSERT` atau `UPDATE` memperbarui sumber data antrean dan detail. Perubahan dari `PEMBAHASAN_HARGA` ke `DISETUJUI` atau `BATAL` memunculkan pemberitahuan di layar. Bunyi bergantung pada pengaturan suara dan izin pemutaran dari peramban setelah interaksi. [Komponen Realtime](../../apps/web/src/components/staff/realtime.tsx) · [Publikasi tabel](../../supabase/migrations/0001_init.sql) · [Penyertaan status lama](../../supabase/migrations/0003_realtime_order_status.sql)

#### 2.4.4 Pembayaran, pengambilan, dan rekap

Untuk tiket `SELESAI` dan belum lunas, pelanggan dapat melihat gambar QRIS statis dan nilai tagihan, membayar melalui aplikasi pembayaran, lalu mengirim bukti. Gambar memakai `QRIS_IMAGE_URL` bila dikonfigurasi dan memiliki gambar contoh bawaan. Server memvalidasi tipe, penanda format, dan ukuran file. Bukti valid masuk sebagai `PENDING` dan kasir mencocokkannya sebelum mencatat pelunasan. Kasir juga dapat langsung mencatat pembayaran tunai. Kedua jalur pelunasan mengunci order di database, memeriksa kesesuaian nominal, dan menolak percobaan pelunasan ulang. Pelunasan tunai menutup bukti yang masih `PENDING`. Admin dapat mencatat pelunasan saja atau sekaligus mencatat penyerahan. Untuk unit siap dikembalikan dari servis yang dibatalkan, Admin dapat mencatat pengambilan tanpa pelunasan servis. [Provider QRIS](../../apps/web/src/lib/payments/provider.ts) · [Validasi bukti](../../apps/web/src/lib/payments/proofs.ts) · [Panel kasir](../../apps/web/src/components/staff/cashier.tsx) · [Transaksi POS](../../supabase/migrations/0004_pos_payments.sql)

Rekap per tanggal WIB menjumlahkan pembayaran `PAID` berdasarkan waktu pelunasan, lalu memisahkan tunai, QRIS, dan total omzet. Penerimaan dihitung dari waktu pembuatan order. Jumlah servis selesai dan unit diambil memakai waktu kejadian dari riwayat status. Tanggal rekap mencakup mulai tengah malam WIB hingga sebelum tengah malam berikutnya. [API rekap](../../apps/web/src/lib/payments/reports.ts) · [Perhitungan rekap](../../supabase/migrations/0004_pos_payments.sql) · [Tampilan rekap](../../apps/web/src/app/admin/reports/report-view.tsx)

#### 2.4.5 WhatsApp dan tenggat otomatis

Provider bawaan `mock` mencatat pesan tanpa mengirimkannya. Konfigurasi `baileys` mengarahkan web ke bot berautentikasi `x-api-key`. Bot menyimpan sesi penyambungan, menampilkan QR di terminal saat diperlukan, dan mencoba menyambung ulang ketika koneksi terputus sesuai jenis gangguan. Endpoint bot `POST /send` mengembalikan `202` setelah menerima pesan dalam antrean memori dengan jeda pengiriman 2–4 detik. `503` menandakan bot terputus atau antrean penuh. Status antrean tidak mengonfirmasi pesan telah sampai. Jika pengiriman gagal, web mencatat kegagalan setelah perubahan bisnis tersimpan. Template mencakup penerimaan, penawaran, pengingat harga, unit selesai, unit siap dikembalikan, pengingat pengambilan, dan struk atau konfirmasi serah terima. [Provider WhatsApp](../../apps/web/src/lib/whatsapp/index.ts) · [Pemberitahuan order](../../apps/web/src/lib/orders/notifications.ts) · [Template WhatsApp](../../apps/web/src/lib/whatsapp/templates.ts) · [HTTP bot](../../services/wa-bot/src/http.ts) · [Antrean](../../services/wa-bot/src/queue.ts) · [Koneksi bot](../../services/wa-bot/src/whatsapp.ts)

Saat proses bot aktif, penjadwal memanggil endpoint internal setiap hari pukul 09.00 WIB. Konfirmasi harga diingatkan mulai hari kerja ke-2 dan penawaran yang masih terbuka dibatalkan mulai hari kerja ke-3. Pengambilan diingatkan mulai hari kerja ke-4 sampai tanggal hari kerja ke-5. Tiket yang masih terbuka menjadi `KEDALUWARSA` dalam pemeriksaan setelah tanggal tenggat. Sabtu dihitung dan Minggu dilewati dalam penghitungan hari kerja. Penjadwal sendiri berjalan setiap hari, termasuk Minggu. Flag pengingat diklaim secara kondisional untuk mengurangi pengiriman ganda ketika eksekusi bertumpang tindih dan dilepas jika provider tidak menerima pesan. Mode WhatsApp mock masih memungkinkan cron mengubah status pada database yang diarahkan oleh konfigurasi web. [Pemicu cron](../../services/wa-bot/src/cron.ts) · [Aturan harian](../../apps/web/src/lib/cron/daily.ts) · [Operasi cron](../../apps/web/src/lib/cron/daily-operations.ts) · [Helper kalender](../../apps/web/src/lib/orders/helpers.ts)

#### 2.4.6 Inventaris endpoint web

| Metode dan rute | Akses | Kegunaan dan hasil utama |
| --- | --- | --- |
| `GET /api/orders`, `GET /api/orders/[id]` | Admin dan Teknisi | Daftar dengan filter dan pencarian, serta detail tiket. |
| `POST /api/orders/photo-ticket`, `POST /api/orders` | Admin | Reservasi unggah dan pembuatan tiket. |
| `POST /api/orders/[id]/quote`, `PATCH /api/orders/[id]/status` | Admin dan Teknisi sesuai matriks | Menyimpan penawaran atau menjalankan transisi. |
| `POST /api/orders/[id]/payments` | Admin | Mencatat tunai atau memverifikasi QRIS, dengan opsi penyerahan unit. |
| `GET /api/reports/daily?date=YYYY-MM-DD`, `GET /api/wa-bot/health` | Admin | Rekap harian dan indikator koneksi WhatsApp. |
| `GET /api/track/[token]` | Pemegang token | Memuat data tracking publik. |
| `POST /api/track/[token]/confirm` | Pemegang token | Mencatat setuju atau batal. |
| `POST /api/track/[token]/qris-proof` | Pemegang token yang memenuhi syarat | Mengirim file bukti dan mencatatnya sebagai `PENDING`. |
| `POST /api/cron/daily` | Internal, dengan Bearer secret | Menjalankan pemeriksaan harga dan pengambilan. |

API mengemas hasil sebagai `{ data }` dengan `200` untuk operasi biasa dan `201` untuk reservasi tiket, pembuatan order, serta pengiriman bukti QRIS. Kesalahan memakai `{ error: { code, message } }`. Kode `400` menunjukkan input tidak valid, `401` sesi tidak tersedia atau kredensial ditolak, `403` peran tidak diizinkan, `404` tiket atau token tidak ditemukan, `409` konflik status atau pelunasan, dan `413` bukti QRIS mencapai batas ukuran. Kesalahan internal dicatat di server dan menghasilkan respons `500` dengan pesan umum. [Endpoint aktual](../../apps/web/src/app/api) · [Penanganan respons dan akses](../../apps/web/src/lib/orders/http.ts) · [Validasi bukti](../../apps/web/src/lib/payments/proofs.ts) · [Validasi pelunasan SQL](../../supabase/migrations/0004_pos_payments.sql)

### 2.5 Pengujian dan Validasi Sistem

Konfigurasi Vitest mengambil `src/**/*.test.ts` dan menjalankan pengujian pada lingkungan Node.js. Terdapat sepuluh berkas pengujian yang dikelompokkan di bawah ini. Audit memeriksa konfigurasi, skenario, dan entitas yang disimulasikan dalam kode pengujian. Status lulus dalam pelaksanaan saat ini tidak diukur. [Konfigurasi Vitest](../../apps/web/vitest.config.mts)

| Cakupan | Skenario yang ditulis | Rujukan |
| --- | --- | --- |
| Akses dan domain | Tujuan halaman peran staf, akses lintas area, validasi transisi, syarat lunas sebelum pengambilan, dan sepuluh status resmi. | [Auth](../../apps/web/src/lib/auth.test.ts) · [Status](../../apps/web/src/lib/orders/state-machine.test.ts) |
| Identitas, waktu, dan reservasi | Normalisasi nomor, format kode dan tanggal WIB, token acak, hari kerja yang melewati Minggu, reservasi terikat staf, masa berlaku dan format jalur foto. | [Helper](../../apps/web/src/lib/orders/helpers.test.ts) · [Tiket foto](../../apps/web/src/lib/orders/photo-ticket.test.ts) |
| Konfirmasi biaya | Persaingan keputusan web dan manual dengan Supabase pengganti. Skenario memeriksa satu keputusan berhasil dan satu mendapat `409`. | [Konfirmasi](../../apps/web/src/lib/orders/confirmation.test.ts) |
| WhatsApp | Notifikasi sesudah penyimpanan, kegagalan pengiriman tanpa membatalkan penyimpanan, serta kontrak HTTP melalui `fetch` pengganti. | [Notifikasi order](../../apps/web/src/lib/orders/notifications.test.ts) · [Provider WhatsApp](../../apps/web/src/lib/whatsapp/index.test.ts) |
| Cron | Perhitungan tenggat, pencegahan pengingat ganda, konflik transisi, dan otorisasi endpoint menggunakan operasi pengganti. | [Logika harian](../../apps/web/src/lib/cron/daily.test.ts) · [Endpoint cron](../../apps/web/src/lib/cron/daily-route.test.ts) |
| Transaksi dan rekap | Empat migrasi asli diterapkan pada PGlite dengan skema Auth dan Storage pengganti. Skenario mencakup pelunasan tunai, bukti QRIS, pengambilan, konflik pembayaran, dan batas hari laporan WIB. | [Integrasi SQL POS](../../apps/web/src/lib/payments/pos.test.ts) |

Validasi yang tampak pada kode mencakup otorisasi staf, pemisahan kolom publik dan internal, token acak, validasi JSON, format dan ukuran gambar, kontrol akses bucket, verifikasi nominal, serta pembaruan status bersyarat. Daftar periksa proyek menandai pengujian satu siklus penuh sebagai selesai. Repositori tidak memuat suite otomatis berbasis peramban yang mereproduksi pengujian itu. Dalam audit dokumentasi ini, pengujian, build, lint, typecheck, layanan bot, migrasi, seed, dan skrip persiapan tidak dijalankan. [Validasi API](../../apps/web/src/lib/orders/http.ts) · [Pembatasan tracking](../../apps/web/src/lib/orders/queries.ts) · [Bukti QRIS](../../apps/web/src/lib/payments/proofs.ts) · [Daftar periksa implementasi](../07-implementation-plan.md)

## BAB 3 · KESIMPULAN

### 3.1 Kesimpulan

POS Servis Elektronik menghubungkan penerimaan unit dengan foto, pencatatan pengecekan dan diagnosis, persetujuan biaya, pengerjaan, pelunasan, dan pengambilan melalui satu tiket dengan riwayat status. Tautan publik memberi pelanggan jalur untuk melihat progres dan mengambil keputusan. Pembaruan bersyarat dalam PostgreSQL mencegah keputusan ganda tercatat, sementara kasir dapat mengendalikan penyerahan unit berdasarkan status pelunasan. [Pembuatan dan perubahan order](../../apps/web/src/lib/orders/mutations.ts) · [Tracking](<../../apps/web/src/app/track/[token]/tracking-view.tsx>) · [Transaksi workflow](../../supabase/migrations/0002_order_workflow.sql) · [Transaksi POS](../../supabase/migrations/0004_pos_payments.sql)

Aturan hari kerja menangani pengingat dan perubahan status saat tenggat tercapai atau terlewati. Rekap harian menggabungkan pembayaran dan aktivitas tiket dalam kalender WIB. Kode menyediakan seluruh jalur tersebut, dan fungsi yang mengandalkan Supabase, WhatsApp, serta jadwal bot memerlukan layanan yang dikonfigurasi dan aktif. [Cron harian](../../apps/web/src/lib/cron/daily.ts) · [Rekap SQL](../../supabase/migrations/0004_pos_payments.sql) · [Panduan operasional](../08-operations-runbook.md)

### 3.2 Saran dan Pengembangan Selanjutnya

1. Tambahkan pengujian otomatis berbasis peramban pada lingkungan terisolasi dengan WhatsApp mock. Prioritaskan satu siklus dari penerimaan hingga pengambilan, lalu tambahkan konflik persetujuan, upload QRIS, dan pembatalan berdasarkan tenggat. Uji juga pemasangan dari layar utama pada perangkat expo. [Konfigurasi Vitest](../../apps/web/vitest.config.mts) · [Manifest web](../../apps/web/public/manifest.webmanifest)
2. Tetapkan aturan retensi foto dan akses tracking setelah tiket ditutup. Pertimbangkan bucket foto privat dengan URL sementara serta pemeriksaan tipe, ukuran, dan jalur foto pada semua jalur penerimaan. Saat ini pemeriksaan jalur tiket berjalan ketika `uploadTicket` disertakan, foto tersimpan pada bucket publik, dan pembacaan tracking berdasarkan token tetap mencakup tiket yang sudah ditutup. [Mutasi order](../../apps/web/src/lib/orders/mutations.ts) · [Validasi jalur unggah](../../apps/web/src/lib/orders/photo-ticket.ts) · [Kebijakan Storage](../../supabase/migrations/0001_init.sql) · [Pembacaan tracking](../../apps/web/src/lib/orders/queries.ts)
3. Pertimbangkan antrean pesan persisten agar pesan yang belum dikirim dapat dilacak dan dicoba kembali setelah bot dimulai ulang. Pisahkan pencatatan penerimaan antrean, pengiriman, dan konfirmasi keterkiriman dalam pemantauan operasional. [Antrean bot](../../services/wa-bot/src/queue.ts) · [HTTP bot](../../services/wa-bot/src/http.ts)
4. Selaraskan dokumentasi kewenangan dengan pilihan yang tampil pada layar Admin dan Teknisi. Tetapkan siapa yang perlu mencatat konfirmasi manual dan mengirim penawaran sebelum memperluas tombol pada antarmuka. [Detail staf](../../apps/web/src/components/staff/order-detail.tsx) · [Aturan status](../../apps/web/src/lib/orders/state-machine.ts)
