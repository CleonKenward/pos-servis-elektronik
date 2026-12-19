# 05 — Integrasi WA Bot Mandiri (Baileys), Realtime, QRIS & Cron Job

## 1. Arsitektur Script WA Mandiri (`services/wa-bot`)
Script berjalan sebagai proses Node.js terpisah di laptop kasir atau VPS, menggunakan library `@whiskeysockets/baileys`.

### Fitur Wajib `services/wa-bot`
1. **Autentikasi QR & Persistensi Sesi**:
   - Gunakan `useMultiFileAuthState('./auth_info')` agar tidak perlu scan QR ulang saat restart.
   - Tampilkan QR code di terminal menggunakan `qrcode-terminal` saat pertama kali dijalankan atau jika sesi terputus.
   - Tangani `connection.update` untuk **auto-reconnect** otomatis (kecuali jika `DisconnectReason.loggedOut`).
   - Jika WhatsApp menolak koneksi dengan kode `405`, ambil versi WhatsApp Web terkini sebelum mencoba koneksi ulang dengan sesi yang sama.
2. **HTTP Server Internal (Express)**:
   - Wajib cek header `x-api-key` cocok dengan `WA_BOT_API_KEY`.
   - `GET /health`: Mengembalikan status koneksi WA (`connected` | `connecting` | `qr_required` | `disconnected`).
   - `POST /send`: Body `{ "phone": "628xxxx", "message": "Teks pesan" }`.
   - `POST /send` mengembalikan `202` saat pesan masuk antrean dan `503` saat WhatsApp belum terhubung atau antrean penuh.
3. **Antrean & Anti-Spam Delay**:
   - Gunakan antrean (*in-memory queue*) sederhana di `wa-bot` dengan jeda acak **2–4 detik** antar pesan keluar agar nomor WA toko aman dari pembatasan.
   - Format JID Baileys: `${phone}@s.whatsapp.net`.
   - **Catatan Operasional**: Wajib gunakan nomor WA khusus toko (bukan nomor pribadi).

### Adapter Pattern di `apps/web`
Buat interface `WhatsAppProvider` di `apps/web/src/lib/whatsapp/`:
- `MockWhatsAppProvider` (`WA_PROVIDER=mock`): Mencetak nomor tujuan dan isi pesan ke console/log (dipakai saat development & automated testing).
- `BaileysHttpProvider` (`WA_PROVIDER=baileys`): Mengirim `POST` ke `${WA_BOT_URL}/send` dengan header `x-api-key`. Kegagalan kirim WA tidak boleh menggagalkan penyimpanan database utama — catat error di log agar bisa di-retry.

### Menjalankan Bot

Untuk menjalankan bot dan Cloudflare Tunnel yang terhubung ke Vercel dari laptop Windows, ikuti [panduan operasional](08-operations-runbook.md).

Isi `services/wa-bot/.env` dari `.env.example` dan gunakan `WA_BOT_API_KEY` serta `CRON_SECRET` yang sama di `apps/web/.env.local`. Pertahankan `WA_PROVIDER=mock` untuk pengujian. Saat beralih ke `baileys`, arahkan `WA_BOT_URL` ke bot dan isi `WEB_APP_URL` di konfigurasi web dengan URL publik yang akan diterima customer.

Jalankan `npm run dev -w services/wa-bot` dari root proyek dan pindai QR dari akun WhatsApp toko. Untuk hasil kompilasi, jalankan `npm run build` dan `npm run start -w services/wa-bot`. Sesi disimpan di `services/wa-bot/auth_info/` saat bot dijalankan sebagai workspace npm.

---

## 2. Template Pesan WhatsApp (7 Pemicu Resmi)
Simpan seluruh fungsi pembuat teks pesan di `apps/web/src/lib/whatsapp/templates.ts`:

1. **Bukti Terima Barang (`BELUM_DIKERJAKAN`)**
```text
Halo Kak {customerName}, terima kasih sudah mempercayakan servis di {shopName}!
Barang Anda sudah kami terima dengan detail:
- No. Tiket: {ticketCode}
- Unit: {deviceName}
- Keluhan: {initialComplaint}
- Kelengkapan: {accessories}

Pantau progres servis & bukti foto kondisi awal secara langsung di link berikut:
{trackingUrl}
```

2. **Pembahasan Harga (`PEMBAHASAN_HARGA`)**
```text
Halo Kak {customerName}, hasil pengecekan untuk tiket {ticketCode} ({deviceName}) sudah keluar:
- Diagnosa: {diagnosis}
- Estimasi Biaya: Rp{formattedPrice}

Silakan konfirmasi *Setuju* atau *Batal* langsung melalui link berikut (atau balas chat ini):
{trackingUrl}

Catatan: Jika tidak ada konfirmasi dalam 3 hari kerja, servis otomatis dibatalkan.
```

3. **Pengingat Konfirmasi Harga (Cron H+2)**
```text
Halo Kak {customerName}, sekadar mengingatkan untuk konfirmasi biaya servis tiket {ticketCode} ({deviceName}) sebesar Rp{formattedPrice}.

Jika belum ada konfirmasi hingga besok (hari ke-3), sistem akan otomatis membatalkan servis dan merakit ulang unit Anda.
Konfirmasi cepat di sini: {trackingUrl}
```
Jika H+3 melewati Minggu, gunakan tanggal konfirmasi dalam pesan.

4. **Selesai / Siap Diambil (`SELESAI`)**
```text
Kabar baik Kak {customerName}! Servis tiket {ticketCode} ({deviceName}) sudah *SELESAI* dan siap diambil.
- Total Biaya: Rp{formattedPrice}
- Batas Pengambilan: {formattedPickupDeadline} (5 hari kerja, di luar hari Minggu)

Anda dapat melihat detail & melakukan pembayaran QRIS melalui link berikut, atau bayar tunai saat pengambilan:
{trackingUrl}

Disclaimer: Melewati batas waktu pengambilan 5 hari kerja, barang di luar tanggung jawab toko.
```

5. **Pengembalian Unit Batal (`PENGEMBALIAN`)**
```text
Halo Kak {customerName}, unit untuk tiket {ticketCode} ({deviceName}) yang dibatalkan sudah selesai dirakit ulang dan siap diambil kembali di toko.
- Batas Pengambilan: {formattedPickupDeadline} (5 hari kerja, di luar hari Minggu)

Detail tiket: {trackingUrl}
Disclaimer: Mohon diambil sebelum batas waktu 5 hari kerja tersebut.
```

6. **Pengingat Pengambilan Barang (Cron H+4)**
```text
Halo Kak {customerName}, mengingatkan bahwa unit servis tiket {ticketCode} ({deviceName}) sudah siap diambil di {shopName}.
Besok ({formattedPickupDeadline}) adalah hari terakhir batas pengambilan 5 hari kerja. Mohon segera diambil ya Kak.

Link detail: {trackingUrl}
```
Gunakan tanggal pengambilan jika tenggat melewati Minggu, atau "Hari ini" jika pengingat baru terkirim pada tanggal tenggat.

7. **Struk Lunas Digital (Pelunasan POS dan `SUDAH_DIAMBIL`)**
```text
Terima kasih Kak {customerName}! Pembayaran untuk tiket {ticketCode} ({deviceName}) telah kami terima dan unit sudah diserahkan.
- Total Dibayar: Rp{formattedAmount}
- Metode: {paymentMethod}
- Waktu: {formattedPaidAt}

Simpan pesan ini sebagai struk digital Anda. Semoga awet ya Kak!
```
Saat pembayaran dicatat sebelum pengambilan, struk mengonfirmasi penerimaan pembayaran. Saat unit diserahkan, pesan pengambilan mencantumkan detail struk jika order sudah lunas, atau konfirmasi pengambilan untuk unit tanpa biaya.

---

## 3. Notifikasi Real-Time ke HP Teknisi
- Di halaman Teknisi (`apps/web`), gunakan **Supabase Realtime** untuk subscribe event `UPDATE` pada tabel `service_orders`.
- Jika `new.status` berubah menjadi `DISETUJUI` atau `BATAL`:
  - Tampilkan banner/toast mencolok di layar Teknisi (contoh: `"Tiket SRV-2611-001 DISETUJUI Customer!"`).
  - Putar audio notifikasi singkat (opsional toggle mute) dan refresh daftar antrean otomatis.

## 4. Integrasi QRIS (MVP + Siap Upgrade)
- Aplikasi memakai interface `PaymentProvider`:
  - **Default MVP (`QRIS_MODE=static`)**: Menampilkan gambar QRIS toko (`/images/qris-toko.png`) + nominal exact di Web Tracking + form upload bukti bayar (terkompresi `< 300 KB`), lalu Admin klik **Verifikasi Lunas** di halaman Kasir.
  - **Upgrade Opsional (`QRIS_MODE=midtrans_sandbox`)**: Generate QRIS dinamis dan aktifkan webhook `/api/webhooks/payment`.

Atur `QRIS_IMAGE_URL` ke gambar QRIS resmi toko sebelum menerima pembayaran. Gambar bawaan hanya berisi contoh visual.

## 5. Cron Job Harian (Pukul 09.00 WIB)
Dijalankan oleh `node-cron` di dalam `services/wa-bot/src/cron.ts` dengan jadwal:
- Schedule: `'0 9 * * *'` dengan timezone `'Asia/Jakarta'`.
- Aksi: Memanggil `POST ${WEB_APP_URL}/api/cron/daily` dengan header `Authorization: Bearer ${CRON_SECRET}`.
- **Urutan proses di `/api/cron/daily`**:
  1. Cek `PEMBAHASAN_HARGA` -> H+3 (skip Minggu) -> ubah ke `BATAL` (`AUTO_TIMEOUT`), log `SYSTEM`.
  2. Cek `PEMBAHASAN_HARGA` -> H+2 (skip Minggu) & `quote_reminder_sent = false` -> kirim WA pengingat, set `true`.
  3. Cek `SELESAI`/`PENGEMBALIAN` -> `todayWIB > pickup_deadline` -> ubah ke `KEDALUWARSA`, log `SYSTEM`.
  4. Cek `SELESAI`/`PENGEMBALIAN` -> `todayWIB >= reminder_date` & `reminder_day4_sent = false` -> kirim WA pengingat H+4, set `true`.
*(Catatan: jalankan cek H+3 sebelum H+2, dan cek H+5 sebelum H+4 agar tiket yang sudah kedaluwarsa tidak ikut terkirim pengingat).*
