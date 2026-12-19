# Panduan menjalankan POS Servis Elektronik

## Pemakaian sehari-hari

| Pengguna | Cara memakai |
| --- | --- |
| Admin atau kasir | Masuk ke [POS produksi](https://pos-servis.vercel.app/login) dengan akun Admin. Buka **Terima Barang** untuk membuat tiket dan mengunggah foto. Buka detail tiket untuk mencatat keputusan dari chat WA, pembayaran, atau serah terima. Rekap tersedia di `/admin/reports`. |
| Teknisi | Masuk lewat halaman yang sama dengan akun Teknisi. Dari antrean, mulai pengecekan, isi diagnosa dan estimasi, lalu lanjutkan pengerjaan setelah pelanggan setuju. Untuk tiket batal, tandai siap dikembalikan setelah unit dirakit kembali. |
| Pelanggan | Buka tautan `/track/<token>` dari pesan WA atau tombol **Salin Link Tracking** di aplikasi staf. Pelanggan dapat melihat progres, menyetujui atau membatalkan penawaran, serta mengunggah bukti QRIS saat opsi bayar tersedia. |

Vercel menjalankan web POS dan API. Supabase Cloud menyimpan akun, tiket, audit status, pembayaran, dan foto serta menyiarkan perubahan status ke layar Teknisi. Bot Baileys di laptop mengirim pesan melalui akun WhatsApp toko yang sudah ditautkan. Cloudflare Tunnel meneruskan permintaan Vercel ke bot di laptop.

Web produksi bisa dibuka saat laptop mati. Supaya WA otomatis berjalan, laptop harus menyala, terhubung ke internet, dan menjalankan **bot dan tunnel**. Setelah restart Windows, jalankan kembali kedua proses dengan langkah di bawah.

## Persiapan PowerShell di Windows

Buka PowerShell biasa dan masuk ke folder yang berisi `package.json` utama.

```powershell
Set-Location -LiteralPath 'C:\Users\ASUS\Documents\ChatGPT\UAS Applied AI'
node --version
npm.cmd --version
```

Repo membutuhkan Node.js minimal `22.13.0`. Gunakan Node.js **24 LTS** agar versi utamanya sama dengan Vercel. Jika `node --version` masih menunjukkan `v18`, pasang Node.js 24 lewat installer Windows, buka ulang PowerShell, kemudian cek dengan `where.exe node` dan `node --version`. [Unduhan resmi Node.js](https://nodejs.org/en/download)

Untuk salinan baru atau setelah `package-lock.json` berubah, pasang dependensi dari folder utama proyek.

```powershell
npm.cmd ci
```

## Menyalakan WA produksi setelah laptop restart

### Terminal 1 untuk bot WhatsApp

Mulai dari folder utama proyek. Jalankan build bot jika `dist/index.js` belum tersedia atau kode bot berubah, lalu jalankan bot.

```powershell
npm.cmd run build -w services/wa-bot
npm.cmd run start -w services/wa-bot
```

Tunggu log `WhatsApp terhubung.` Bot mendengarkan di `127.0.0.1:3001`. Biarkan terminal ini terbuka. Jika QR tampil, buka **WhatsApp → Perangkat tertaut → Tautkan perangkat** di HP toko, lalu pindai QR dari terminal. Bot menyimpan sesi di `services/wa-bot/auth_info/` dan biasanya langsung terhubung setelah restart.

### Terminal 2 untuk Cloudflare Tunnel

Buka PowerShell kedua di folder utama proyek. Perintah ini memakai tunnel `pos-servis-wa` yang sudah dibuat untuk `wa-pos-servis.sociospark.my.id`.

```powershell
& '.\services\wa-bot\dist\cloudflare\cloudflared.exe' tunnel --no-autoupdate run --token-file '.\services\wa-bot\dist\cloudflare\.env.tunnel-token'
```

Tunggu log `Registered tunnel connection` dan biarkan terminal terbuka. Di [dashboard Admin produksi](https://pos-servis.vercel.app/admin), cek indikator **WA Bot Online**. Indikator itu mengecek bot dari server Vercel. Untuk menghentikan proses yang Anda jalankan di terminal, tekan `Ctrl+C` di masing-masing terminal.

Jika terminal menunjukkan `EADDRINUSE`, cek proses yang sudah mendengarkan di port `3001` dengan `Get-NetTCPConnection -State Listen -LocalPort 3001`. Jika indikator Admin sudah online, proses bot yang berjalan bisa dipakai.

### Memulihkan binary atau token tunnel

Folder `services/wa-bot/dist/cloudflare/` pada laptop ini menyimpan `cloudflared.exe` dan `.env.tunnel-token`. Pertahankan kedua file tersebut saat membersihkan hasil build. Jika binary hilang, buat kembali folder itu dan simpan executable Windows resmi dengan nama `cloudflared.exe`. [Unduhan Cloudflare](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/)

Jika token hilang, buka Cloudflare Dashboard → **Networking → Tunnels → pos-servis-wa → Add a replica**. Ambil nilai setelah `--token` dari perintah yang ditampilkan, lalu simpan nilainya saja sebagai satu baris di `.env.tunnel-token`. Jalankan kembali perintah Terminal 2. [Panduan token Cloudflare](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/remote-tunnel-permissions/)

## Menjalankan web di laptop

Gunakan ini untuk pengembangan atau pengujian. Dari folder utama proyek, periksa `apps/web/.env.local` dan pertahankan `WA_PROVIDER=mock` untuk simulasi pengiriman. Jalankan perintah berikut dan buka [halaman login lokal](http://localhost:3000/login).

```powershell
npm.cmd run dev
```

Web lokal saat panduan ini dibuat memakai Supabase Cloud yang dikonfigurasi di `.env.local`. Mode `mock` hanya menyimulasikan pengiriman WA. Pembuatan tiket, unggah foto, perubahan status, dan transaksi tetap masuk ke database yang dipilih. Untuk menguji data secara terpisah, isi URL dan kunci dari proyek Supabase uji di `apps/web/.env.local`. Gunakan `WEB_APP_URL=http://localhost:3000` jika tautan tracking tiket uji akan dibuka di laptop yang sama.

Periksa perubahan kode sebelum deployment dari folder utama proyek.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
```

## Konfigurasi dan pemulihan

| Lokasi | Pengaturan yang perlu diketahui |
| --- | --- |
| `apps/web/.env.local` | Setting web lokal. `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` menghubungkan web ke Supabase. `SUPABASE_SERVICE_ROLE_KEY` dipakai oleh server. `WA_PROVIDER=mock` dipakai untuk pengujian. `WEB_APP_URL` menentukan alamat pada tautan pelanggan. |
| `services/wa-bot/.env` | Setting bot lokal. `HOST=127.0.0.1` dan `PORT=3001` adalah alamat origin tunnel. `WA_BOT_API_KEY` mengamankan `/health` dan `/send`. `WEB_APP_URL` di file ini menentukan tujuan cron dan `CRON_SECRET` mengautentikasi panggilan cron. |
| `services/wa-bot/auth_info/` | Sesi login WhatsApp. Simpan sebagai data privat. Jika log menyebut sesi keluar, hentikan bot, pindahkan folder sesi lama ke cadangan privat, mulai ulang bot, dan pindai QR baru dari HP toko. |
| Vercel → `po-s-service/pos-servis` → Settings → Environment Variables | Di lingkungan **Production**, gunakan `WA_PROVIDER=baileys`, `WA_BOT_URL=https://wa-pos-servis.sociospark.my.id`, `WEB_APP_URL=https://pos-servis.vercel.app`, dan `WA_BOT_API_KEY` sebagai secret yang nilainya sama dengan bot lokal. Setelah mengubah env, lakukan **Redeploy** pada deployment produksi. |
| Cloudflare → `pos-servis-wa` | Tunnel menggunakan subdomain tetap `wa-pos-servis.sociospark.my.id` dan origin `http://127.0.0.1:3001`. Jalur yang diteruskan adalah `/health` dan `/send`. |

Simpan file `.env`, `.env.local`, `.env.tunnel-token`, dan folder `auth_info/` di tempat privat. Gunakan masing-masing `.env.example` sebagai template saat file lokal belum ada. Isi kunci dari layanan terkait dan pertahankan file lokal yang sudah dikonfigurasi. [Pengaturan env Vercel](https://vercel.com/docs/environment-variables/managing-environment-variables)

### Supabase dan pembayaran

Supabase Cloud yang sudah dipakai cukup dikelola lewat dashboard proyek. Untuk **proyek Supabase Cloud baru**, jalankan [cloud_setup_all.sql](../supabase/cloud_setup_all.sql) satu kali di SQL Editor. Hubungkan URL proyek, anon key, dan service role key yang sesuai ke web. Setiap akun staf di Supabase Auth memerlukan baris `public.users` dengan UUID yang sama dan role `ADMIN` atau `TECHNICIAN`. Perintah `npm.cmd run setup:live` ditujukan untuk penyiapan demo. Perintah itu membuat akun contoh bila perlu, mengatur profil staf, dan dapat mengubah konfigurasi Storage. [Skema, bucket, dan migrasi](03-database-schema.md)

Kasir bisa mencatat pembayaran tunai. Untuk QRIS statis, isi `QRIS_IMAGE_URL` produksi dengan gambar QRIS resmi toko dan redeploy. Gambar bawaan adalah contoh. Setelah pelanggan mengunggah bukti, cocokkan pembayaran, lalu klik **Verifikasi Lunas**. Rekap kasir memakai tanggal WIB. [Alur layar dan bukti pembayaran](06-ui-and-media-flow.md)

### Cron harian pukul 09.00 WIB

Bot menjalankan scheduler saat proses dimulai. Pada konfigurasi laptop saat panduan ini dibuat, `WEB_APP_URL` di `services/wa-bot/.env` masih menunjuk ke `http://localhost:3000`. Pengiriman WA yang dipicu oleh aktivitas di Vercel sudah dikonfigurasi. Agar pengingat dan perubahan status harian berjalan lewat Vercel, atur `WEB_APP_URL=https://pos-servis.vercel.app` pada **env bot**, cocokkan `CRON_SECRET` bot dengan variabel **Production** di Vercel, lalu restart bot. Jika nilai di Vercel ikut berubah, lakukan redeploy. Pastikan proses bot berjalan dan laptop tersambung saat jadwal tiba.

Cron mengingatkan konfirmasi harga pada hari kerja ke-2, membatalkan otomatis pada hari kerja ke-3, mengingatkan pengambilan pada hari kerja ke-4, dan menandai tiket kedaluwarsa setelah lewat tenggat hari kerja ke-5. Hari Minggu dilewati dalam perhitungan tenggat. Cron dapat mengubah status tiket, jadi gunakan pemeriksaan kesehatan bot untuk mengetes koneksi. Mode `mock` tetap memungkinkan perubahan status jika cron diarahkan ke web lokal yang menggunakan database produksi. [Aturan status dan tenggat](02-state-machine-rules.md) · [Integrasi dan cron](05-integrations-and-cron.md)

## Diagnosis cepat

| Gejala | Pemeriksaan pertama |
| --- | --- |
| Web Vercel terbuka, tetapi **WA Bot Offline** | Cek log `WhatsApp terhubung.` di terminal bot dan `Registered tunnel connection` di terminal tunnel. Muat ulang dashboard Admin. |
| QR tampil setelah restart | Pindai dari HP akun toko. Jika sesi keluar, ikuti langkah pemulihan `auth_info/`. |
| Bot mencatat `Connection Failure` dengan kode `405` | Bot akan mencoba versi WhatsApp Web terkini pada koneksi ulang. Jika masih memakai hasil build lama, hentikan bot, build ulang, lalu jalankan kembali. |
| Hostname tunnel memberi HTTP `530` dengan kode `1033` | Cloudflare belum menemukan konektor tunnel yang aktif. Jalankan Terminal 2, lalu tunggu log `Registered tunnel connection`. |
| Hostname tunnel memberi HTTP `502` | Tunnel gagal menjangkau bot. Pastikan bot aktif di `127.0.0.1:3001`. |
| Membuka `/health` pada hostname tunnel memberi HTTP `401` | Endpoint bot memerlukan header `x-api-key`. Gunakan indikator Admin atau perintah diagnosis di bawah. |
| Bot online tetapi WA dari order belum diterima | Cek `WA_PROVIDER=baileys` pada deployment produksi, nomor WA pelanggan, dan log terminal bot. Indikator online menunjukkan koneksi, sedangkan penerimaan pesan bisa dicek lewat tiket uji dengan nomor yang Anda kuasai. |
| Cron log menunjukkan HTTP `401` | Periksa kesamaan `CRON_SECRET` pada bot dan deployment tujuan. Jika log menyebut gagal menghubungi endpoint, periksa `WEB_APP_URL`, internet, dan ketersediaan web. |

Cek bot lokal dan hostname tunnel tanpa mengirim pesan. Perintah membaca kunci dari env bot dan hanya menampilkan hasil pemeriksaan.

```powershell
@'
for (const url of [
  'http://127.0.0.1:3001/health',
  'https://wa-pos-servis.sociospark.my.id/health',
]) {
  try {
    const response = await fetch(url, {
      headers: { 'x-api-key': process.env.WA_BOT_API_KEY },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    console.log(url, response.status, response.ok ? (await response.json()).status : '');
  } catch (error) {
    console.log(url, error.cause?.code ?? error.name);
  }
}
'@ | node --env-file=services/wa-bot/.env --input-type=module -
```

Jika keduanya menampilkan `200 connected`, bot lokal dan tunnel siap. Indikator **WA Bot Online** di Vercel mengonfirmasi aplikasi produksi juga dapat mengaksesnya.

## Dokumentasi yang lebih teknis

- [01 — Gambaran produk dan alur servis](01-product-overview.md)
- [02 — Status, tenggat, dan proteksi konfirmasi ganda](02-state-machine-rules.md)
- [03 — Tabel, transaksi, dan migrasi Supabase](03-database-schema.md)
- [04 — Kontrak endpoint staf, pelanggan, dan cron](04-api-contracts.md)
- [05 — Bot WhatsApp, template pesan, realtime, dan QRIS](05-integrations-and-cron.md)
- [06 — Layar Admin, Teknisi, tracking, dan foto](06-ui-and-media-flow.md)
- [07 — Checklist implementasi](07-implementation-plan.md)
