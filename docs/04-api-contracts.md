# 04 — API Contracts (`apps/web/src/app/api/**`)

Semua response menggunakan JSON dengan format konsisten:
- Sukses: `{ "data": ... }`
- Error: `{ "error": { "code": "ERROR_CODE", "message": "Pesan ramah pengguna" } }`

## 1. Endpoint Staf (Wajib Auth Session Admin / Teknisi)

### `POST /api/orders` (Role: `ADMIN`)
Membuat order servis baru, upsert customer berdasarkan `phone_wa`, simpan URL foto awal, catat `status_logs`, dan trigger WA bukti terima.
- **Request Body**:
```json
{
  "customerName": "Budi Santoso",
  "phoneWa": "081234567890",
  "deviceName": "Laptop Asus VivoBook 14",
  "initialComplaint": "Mati total saat dicas",
  "accessories": "Charger original, tas laptop",
  "photoUrls": ["https://.../orders/SRV-2611-001/1732510000_0.webp"]
}
```
- **Response `201 Created`**: Data order lengkap termasuk `ticket_code`, `tracking_token`, dan `trackingUrl`.
- Form staf mengirim `uploadTicket` dari endpoint reservasi bersama URL foto yang memakai kode yang sama. Permintaan ulang dengan reservasi yang sama mengembalikan order yang sudah tersimpan.

### `POST /api/orders/photo-ticket` (Role: `ADMIN`)
Mengalokasikan kode dengan sequence tiket yang sama sebelum kamera mengunggah foto. Respons `201 Created` memuat `ticketCode`, `uploadTicket`, dan `expiresAt` (milidetik Unix). Reservasi ditandatangani server, berlaku satu jam, dan terikat ke Admin yang memintanya.

### `GET /api/orders?status=PENGECEKAN&search=SRV` (Role: `ADMIN`, `TECHNICIAN`)
Mengambil daftar antrean order beserta nama customer, jumlah foto, dan info status pembayaran. Diurutkan terbaru atau berdasarkan prioritas status.
`scope=work` tanpa filter status mengembalikan lima status antrean kerja Teknisi.

### `GET /api/wa-bot/health` (Role: `ADMIN`)
Proxy status bot yang memakai kunci bot di server dan mengembalikan `{ "data": { "online": true } }` saat status bot `connected`.

### `GET /api/orders/[id]` (Role: `ADMIN`, `TECHNICIAN`)
Mengambil detail lengkap satu order: data customer, foto (`order_photos`), timeline (`status_logs`), dan riwayat `payments`.

### `POST /api/orders/[id]/quote` (Role: `TECHNICIAN`, `ADMIN`)
Input diagnosa dan estimasi biaya saat status `PENGECEKAN` -> mengubah status menjadi `PEMBAHASAN_HARGA`, mengisi `quote_sent_at`, dan mengirim WA rincian harga + link tracking.
- **Request Body**:
```json
{
  "diagnosis": "IC Power rusak, perlu penggantian komponen",
  "estimatedPrice": 350000
}
```

### `PATCH /api/orders/[id]/status` (Role: `ADMIN`, `TECHNICIAN`)
Mengubah status order sesuai matriks transisi valid di `docs/02-state-machine-rules.md`.
- **Request Body**:
```json
{
  "targetStatus": "DISETUJUI",
  "notes": "Customer setuju lewat chat WA langsung"
}
```
- **Aturan Khusus**:
  - Untuk masuk ke `PEMBAHASAN_HARGA`, gunakan `POST /api/orders/[id]/quote` dengan diagnosa dan estimasi biaya.
  - Jika transisi dari `PEMBAHASAN_HARGA` -> `DISETUJUI` / `BATAL`, gunakan **Atomic Update** dengan `approval_source = 'MANUAL_WA'`. Jika sudah berubah, kembalikan **`409 Conflict`**.
  - Jika `targetStatus` = `SELESAI` atau `PENGEMBALIAN`, otomatis hitung `reminder_date` (H+4) & `pickup_deadline` (H+5 skip Minggu) dan kirim WA notifikasi ambil.
  - Jika `targetStatus` = `SUDAH_DIAMBIL` dari `SELESAI`, validasi `payment_status === 'PAID'`.
  - Saat status menjadi `SUDAH_DIAMBIL`, kirim struk digital dari data pembayaran lunas atau konfirmasi pengambilan jika data struk tidak tersedia.

Pembuatan order, pengiriman penawaran, dan perubahan status menyimpan data dan audit terlebih dahulu. Kegagalan WhatsApp dicatat tanpa mengubah respons transaksi yang berhasil.

### `POST /api/orders/[id]/payments` (Role: `ADMIN`)
Mencatat pembayaran Cash atau memverifikasi pembayaran QRIS statis.
- **Request Body**:
```json
{
  "method": "CASH",
  "amount": 350000,
  "markAsPickedUp": true
}
```
- Untuk QRIS, gunakan `method: "QRIS"` dan sertakan `paymentId` dari bukti `PENDING` pada detail order. Detail untuk Admin memuat URL sementara untuk membuka bukti.
- Hanya order `SELESAI` dengan pembayaran `UNPAID` yang menerima pelunasan. Nominal harus sama dengan tagihan. Pembayaran ganda, nominal berbeda, dan bukti yang sudah berubah menghasilkan `409 Conflict`.
- Respons `200 OK` berisi `{ "data": { "order": ..., "payment": ... } }`. Kedua status pembayaran menjadi `PAID`. Jika `markAsPickedUp` bernilai `true`, status order menjadi `SUDAH_DIAMBIL` dan audit ditulis dalam transaksi yang sama. Struk WhatsApp dikirim setelah transaksi tersimpan.

### `GET /api/reports/daily?date=2026-11-25` (Role: `ADMIN`)
Respons `data` memuat `date`, `totalCash`, `totalQris`, `totalRevenue`, `ordersReceived`, `ordersCompleted`, `ordersPickedUp`, `ordersCompletedOrPickedUp`, dan `transactions`. Daftar berisi transaksi `PAID` menurut `paid_at`, dari terbaru, dengan ID order dan transaksi, tiket, unit, nama customer, metode, nominal, dan waktu bayar. Jumlah selesai dan diambil berdasarkan audit. `ordersCompletedOrPickedUp` menghitung satu kali per tiket meski kedua status terjadi pada tanggal yang sama. Semua hitungan mengikuti tanggal kalender WIB. Tanggal yang tidak valid menghasilkan `400 Bad Request`.

---

## 2. Endpoint Publik Customer (Tanpa Login, Dilindungi `tracking_token`)

### `GET /api/track/[token]`
Mengambil data publik order untuk Web Monitoring:
- `ticket_code`, `device_name`, `initial_complaint`, `accessories`, `diagnosis`, `estimated_price`, `status`, `payment_status`, `pickup_deadline`, `photos`, `timeline` (`status_logs`), serta info pembayaran QRIS jika `status === 'SELESAI'`.
- **Privasi**: Jangan kembalikan nomor HP penuh customer atau data internal staf (`email`, `fcm_token`). Return `404` jika token tidak ditemukan.
- Setiap entri `timeline` publik berisi `status` dan `created_at`. Catatan dan identitas pencatat tersedia di detail staf.
- Untuk order `SELESAI` yang belum dibayar, `qris` berisi `mode: "static"`, `image_url`, `amount` dalam rupiah, dan boolean `proof_pending`. `QRIS_IMAGE_URL` mengatur URL gambar dan menggunakan `/images/qris-toko.png` secara default. `qris` bernilai `null` untuk kondisi lain. File bukti hanya dapat dibuka oleh Admin.

### `POST /api/track/[token]/confirm`
Eksekusi tombol **Setuju Servis** atau **Batalkan** oleh Customer.
- **Request Body**:
```json
{
  "decision": "APPROVE"
}
```
*(Nilai valid: `"APPROVE"` -> `DISETUJUI`, `"CANCEL"` -> `BATAL`)*
- **Atomic Update**: Hanya berhasil jika `status === 'PEMBAHASAN_HARGA'`. Set `approval_source = 'WEB'`.
- **Error `409 Conflict`**: Jika status bukan lagi `PEMBAHASAN_HARGA` (misalnya sudah dikonfirmasi Admin lewat chat WA atau sudah timeout H+3).

### `POST /api/track/[token]/qris-proof`
Customer mengirim isi file terkompresi sebagai request body dengan `Content-Type: image/webp` atau `image/jpeg`. Endpoint memvalidasi ukuran di bawah 300 KB, mengunggah file ke bucket privat Supabase, dan menyimpan record `payments` dengan `status = 'PENDING'` saat order `SELESAI` dan `UNPAID`. Respons `201 Created` berisi `{ "data": { "status": "PENDING" } }`. Tiket yang sudah punya bukti pending atau sudah tidak memenuhi kondisi menghasilkan `409 Conflict`. File terlalu besar menghasilkan `413 Payload Too Large`.

---

## 3. Endpoint Internal & Webhook

### `POST /api/cron/daily`
- **Auth**: Header `Authorization: Bearer <CRON_SECRET>`.
- Menjalankan pengecekan harian dengan urutan H+3 batal otomatis, H+2 pengingat harga, lewat H+5 kedaluwarsa, lalu H+4 pengingat ambil.
- Ringkasan di `data` berisi `quotesCancelled`, `quoteRemindersSent`, `pickupsExpired`, `pickupRemindersSent`, dan `reminderFailures`. Pengingat dihitung saat provider menerima pesan. Jika provider menolak pengiriman, pengingat tetap dapat dicoba kembali selama tiket masih memenuhi syarat.

### `POST /api/webhooks/payment` *(Opsional untuk upgrade QRIS Dinamis Midtrans/Xendit)*
- Verifikasi signature payment gateway -> update `payments.status = 'PAID'` dan `service_orders.payment_status = 'PAID'` -> kirim WA konfirmasi lunas.
