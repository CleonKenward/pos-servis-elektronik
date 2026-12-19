# Alur POS Servis Elektronik

## 1. Alur pengguna dari penerimaan hingga pengambilan

```mermaid
flowchart TD
    subgraph Intake["Penerimaan dan pemeriksaan"]
        Login["Staf masuk dengan email dan kata sandi"] --> Access{"Sesi dan peran valid?"}
        Access -->|Tidak| LoginError["Tampilkan kesalahan masuk atau profil staf belum tersedia"]
        LoginError --> Login
        Access -->|Admin atau Kasir| Input["Isi data pelanggan dan unit, lalu kompres 1–3 foto"]
        Input --> Save{"Reservasi tiket, unggahan, dan penyimpanan berhasil?"}
        Save -->|Tidak| RetryIntake["Perbaiki isian atau ulangi unggahan dan penyimpanan"]
        RetryIntake --> Input
        Save -->|Ya| New["BELUM_DIKERJAKAN · tautan tracking tersedia"]
        New --> Check["Teknisi mulai PENGECEKAN"]
        Access -->|Teknisi| Queue["Buka tiket penerimaan di antrean kerja"]
        Queue --> Check
        Check --> Quote["Teknisi masukkan diagnosis dan estimasi biaya"]
        Quote --> ValidQuote{"Penawaran berhasil disimpan?"}
        ValidQuote -->|Tidak| QuoteError["Perbaiki isian atau muat ulang jika status berubah"]
        QuoteError --> Quote
    end

    subgraph Decision["Penawaran dan konfirmasi"]
        NotifyQuote["Sistem mencoba mengirim penawaran via WhatsApp"] --> Offer["PEMBAHASAN_HARGA · menunggu keputusan"]
        Offer -->|Tautan pelanggan| Token{"Token valid dan tiket ditemukan?"}
        Token -->|Tidak| Missing["404 · buka tautan yang benar atau hubungi toko"]
        Token -->|Ya| Submit["Pelanggan pilih Setuju atau Batal di web"]
        Offer -->|Balasan WhatsApp| Manual["Admin catat Setuju atau Batal secara manual"]
        Offer -->|Menunggu jawaban| QuoteClock{"Cron mengecek hari kerja WIB"}
        QuoteClock -->|H+2 dan masih menunggu| RemindQuote["Coba kirim pengingat penawaran"]
        RemindQuote --> Offer
        QuoteClock -->|Mulai H+3 dan masih menunggu| AutoCancel["Ajukan pembatalan otomatis"]
        Submit --> Atomic{"Keputusan tersimpan saat status masih PEMBAHASAN_HARGA?"}
        Manual --> Atomic
        AutoCancel --> Atomic
        Atomic -->|Status sudah berubah| Conflict["409 untuk permintaan pengguna · muat status terkini"]
        Atomic -->|Setuju| Approved["DISETUJUI"]
        Atomic -->|Batal atau waktu habis| Cancelled["BATAL"]
    end

    subgraph Pickup["Pengerjaan, pelunasan, dan pengambilan"]
        Repair["Teknisi mulai DALAM_PENGERJAAN"] --> Done["SELESAI · barang siap diambil"]
        Reassemble["Teknisi merakit ulang unit"] --> Return["PENGEMBALIAN · tanpa biaya"]
        Done -->|Bayar di toko| Cash["Kasir mencatat pembayaran tunai"]
        Done -->|Bayar lewat QRIS statis| Proof{"Bukti valid dan tiket masih menerima bukti?"}
        Proof -->|400 atau 413| RetryProof["Pilih ulang gambar WebP atau JPEG di bawah 300 KB"]
        RetryProof --> Proof
        Proof -->|409| ReloadProof["Muat status terkini · cek bukti tertunda atau perubahan tiket"]
        Proof -->|201| Pending["Bukti PENDING · kasir memeriksa bukti"]
        Pending --> Payment
        Cash --> Payment{"Pelunasan cocok dengan tagihan dan masih dapat dicatat?"}
        Payment -->|Tidak| RetryPayment["Nominal atau status bertentangan · periksa dan muat ulang"]
        Payment -->|Ya| Paid["PAID · sistem mencoba mengirim struk WhatsApp"]
        Paid --> Collect["Kasir catat pengambilan saat pelunasan atau setelahnya"]
        Return --> Collect
        Collect --> Closed["SUDAH_DIAMBIL"]
        Done -.-> Window{"Belum diambil saat cron memeriksa?"}
        Return -.-> Window
        Window -->|H+4 sampai H+5| RemindPickup["Coba kirim pengingat pengambilan jika masih memenuhi syarat"]
        RemindPickup -.-> Window
        Window -->|Lewat H+5| Expired["KEDALUWARSA"]
    end

    ValidQuote -->|Ya| NotifyQuote
    Approved --> Repair
    Cancelled --> Reassemble
```

Admin menerima unit, menyimpan foto, dan mendapatkan tautan tracking yang bisa disalin. Teknisi memeriksa unit dan mengirim penawaran. Pelanggan membuka tautan tanpa login dengan token acak. Apabila data penawaran salah, staf memperbaiki isian sebelum mengirim ulang. Jika konfirmasi web bersamaan dengan input staf atau cron, hanya perubahan pertama yang berlaku. Saat menerima `409`, halaman pelanggan menyembunyikan tombol konfirmasi dan mencoba memuat ulang status. Cron melewati pembaruan jika status sudah berubah. [Form penerimaan](../../apps/web/src/components/staff/intake.tsx) · [Detail staf](../../apps/web/src/components/staff/order-detail.tsx) · [Tracking pelanggan](../../apps/web/src/app/track/%5Btoken%5D/tracking-view.tsx) · [Mutasi tiket](../../apps/web/src/lib/orders/mutations.ts)

Tenggat dihitung dalam WIB dengan melewati Minggu. Sistem menjadwalkan pengingat harga mulai H+2 sebelum H+3 dan membatalkan penawaran yang masih menunggu mulai H+3. Ketika unit siap diambil, sistem menghitung pengingat H+4 dan tenggat H+5 dari tanggal siap diambil. Status menjadi `KEDALUWARSA` jika tiket masih `SELESAI` atau `PENGEMBALIAN` ketika cron berjalan setelah tanggal tenggat. [Helper kalender](../../apps/web/src/lib/orders/helpers.ts) · [Logika cron harian](../../apps/web/src/lib/cron/daily.ts)

QRIS statis memerlukan bukti dan verifikasi kasir sebelum pembayaran dinyatakan lunas. Bukti `409` dapat berarti sudah ada unggahan yang menunggu atau tiket berubah. Bukti berformat salah menghasilkan `400`, dan ukuran mulai 300.000 byte menghasilkan `413`. Tiket `SELESAI` hanya dapat ditutup setelah lunas. Pelunasan dan pengambilan dapat dicatat dalam satu transaksi. Tiket `PENGEMBALIAN` dapat ditutup tanpa biaya, lalu sistem mencoba mengirim konfirmasi pengambilan. [Unggahan bukti QRIS](../../apps/web/src/lib/payments/proofs.ts) · [Panel kasir](../../apps/web/src/components/staff/cashier.tsx) · [Transaksi POS](../../supabase/migrations/0004_pos_payments.sql) · [Notifikasi order](../../apps/web/src/lib/orders/notifications.ts)

## 2. Alur antarkomponen sistem

```mermaid
flowchart LR
    subgraph Users["Pengguna"]
        Admin["Admin dan Kasir"]
        Technician["Teknisi"]
        Customer["Pelanggan"]
    end

    subgraph Web["Aplikasi Next.js"]
        StaffUI["Antarmuka staf"]
        TrackUI["Tracking dengan token"]
        Api["Server dan API · validasi peran, token, dan input"]
        ErrorReply["Respons kesalahan · tampilkan pesan atau muat ulang"]
        Wake["Endpoint cron · validasi Bearer"]
        Adapter{"Pilihan provider WhatsApp"}
        Mock["Mock · catat tanpa mengirim"]
    end

    subgraph Supabase["Supabase"]
        Auth["Supabase Auth · sesi staf"]
        DB[("PostgreSQL · tiket, pelanggan, foto, audit, pembayaran")]
        Rpc["RPC PostgreSQL · perubahan status dan audit satu transaksi"]
        Photos["Storage order-photos · foto penerimaan publik"]
        Proofs["Storage qris-proofs · bukti QRIS privat"]
        Realtime["Realtime · perubahan service_orders"]
    end

    subgraph Bot["Layanan WhatsApp terpisah"]
        Scheduler["node-cron · 09.00 WIB"]
        Baileys["Express dan Baileys · antrean pengiriman"]
        CronLog["Catat kegagalan pemicu cron"]
    end

    Message["Pesan WhatsApp pelanggan"]

    Admin --> StaffUI
    Technician --> StaffUI
    Customer --> TrackUI
    StaffUI -->|Masuk dan kelola tiket| Api
    TrackUI -->|Lihat tiket, konfirmasi, kirim bukti| Api
    Api <-->|Periksa sesi staf| Auth
    Api -->|Baca profil peran, antrean, detail, dan tracking| DB
    Api -->|Buat tiket, transisi, POS, dan rekap| Rpc
    Rpc --> DB
    DB --> Realtime
    Realtime -->|Perbarui antrean dan beri tahu Teknisi| StaffUI
    StaffUI -->|Unggah foto yang sudah dikompres| Photos
    Photos -->|Tampilkan foto penerimaan| TrackUI
    Api <-->|Simpan bukti atau buat tautan sementara Admin| Proofs
    Scheduler -->|POST tugas harian| Wake
    Wake -->|Jalankan pemeriksaan tenggat dan pengingat| Api
    Wake -.->|401 jika kredensial salah| CronLog
    Api -.->|Validasi gagal, data hilang, konflik, atau gangguan| ErrorReply
    ErrorReply -.-> StaffUI
    ErrorReply -.-> TrackUI
    Api -->|Notifikasi setelah transaksi atau pengingat cron| Adapter
    Adapter -->|mock| Mock
    Adapter -->|baileys| Baileys
    Baileys --> Message
    Message --> Customer
```

Server Next.js memeriksa sesi dan peran staf, lalu mengakses PostgreSQL untuk membaca data dan memanggil RPC. Perubahan status dan pencatatan audit berada dalam satu transaksi database. Foto penerimaan diunggah langsung oleh browser setelah kompresi. Bukti QRIS melalui server, dan Admin mendapat tautan sementara untuk membuka bukti tertunda yang memenuhi syarat. Supabase Realtime memperbarui antrean Teknisi dan menampilkan notifikasi untuk perpindahan dari pembahasan harga ke setuju atau batal. [Proteksi halaman](../../apps/web/src/proxy.ts) · [Otorisasi API](../../apps/web/src/lib/orders/http.ts) · [RPC tiket dan audit](../../supabase/migrations/0002_order_workflow.sql) · [Penyimpanan dan RLS](../../supabase/migrations/0001_init.sql) · [Akses bukti](../../apps/web/src/lib/orders/queries.ts) · [Realtime Teknisi](../../apps/web/src/components/staff/realtime.tsx)

Layanan bot menjadwalkan pemicu internal pukul 09.00 WIB. Endpoint cron memvalidasi kredensial sebelum memeriksa tenggat. Provider `mock` hanya mencatat, sedangkan mode `baileys` menyerahkan pesan ke layanan bot berautentikasi. Kegagalan WhatsApp setelah transaksi dicatat tanpa membatalkan data tiket. Pengingat cron yang ditolak provider dapat dicoba lagi selama tiket memenuhi syarat. [Pemicu cron](../../services/wa-bot/src/cron.ts) · [Endpoint internal](../../apps/web/src/app/api/cron/daily/route.ts) · [Adapter WhatsApp](../../apps/web/src/lib/whatsapp/index.ts) · [Notifikasi order](../../apps/web/src/lib/orders/notifications.ts) · [Logika pengingat](../../apps/web/src/lib/cron/daily.ts)
