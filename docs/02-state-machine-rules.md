# 02 — State Machine & Aturan Bisnis

## 1. Daftar 10 Status Resmi
Nilai kolom `service_orders.status` wajib menggunakan salah satu enum string berikut:
1. `BELUM_DIKERJAKAN`
2. `PENGECEKAN`
3. `PEMBAHASAN_HARGA`
4. `DISETUJUI`
5. `DALAM_PENGERJAAN`
6. `SELESAI`
7. `BATAL`
8. `PENGEMBALIAN`
9. `SUDAH_DIAMBIL`
10. `KEDALUWARSA`

## 2. Matriks Transisi Status & Aksi Sistem
| Status Tujuan | Status Asal Valid | Aktor Pemicu | Aksi Sistem Otomatis |
| :--- | :--- | :--- | :--- |
| `BELUM_DIKERJAKAN` | *(Order Baru)* | Admin | Simpan order & foto awal, generate `ticket_code` & `tracking_token`, tulis `status_logs`, kirim WA bukti terima + link tracking. |
| `PENGECEKAN` | `BELUM_DIKERJAKAN` | Teknisi | Assign `technician_id`, tulis `status_logs`, update timeline Web Tracking. |
| `PEMBAHASAN_HARGA` | `PENGECEKAN` | Teknisi / Admin | Simpan `diagnosis`, `estimated_price`, isi `quote_sent_at = NOW()` (acuan cron H+2 & H+3 skip Minggu), kirim WA rincian + link Setuju/Batal. |
| `DISETUJUI` | `PEMBAHASAN_HARGA` | Customer (Web) / Admin / Teknisi (Manual WA) | Eksekusi **Atomic Update**, isi `approval_source` (`WEB` / `MANUAL_WA`), kunci tombol Web Tracking, kirim notifikasi real-time ke Teknisi. |
| `BATAL` | `PEMBAHASAN_HARGA` | Customer (Web) / Admin / Teknisi / System (H+3) | Eksekusi **Atomic Update**, isi `approval_source` (`WEB` / `MANUAL_WA` / `AUTO_TIMEOUT`), kunci tombol Web Tracking, kirim notifikasi real-time ke Teknisi untuk merakit ulang unit. |
| `DALAM_PENGERJAAN` | `DISETUJUI` | Teknisi | Tulis `status_logs`, update timeline Web Tracking. |
| `SELESAI` | `DALAM_PENGERJAAN` | Teknisi | Isi `ready_at = NOW()`, hitung `reminder_date` (H+4 kerja) & `pickup_deadline` (H+5 kerja, skip Minggu), buka opsi bayar QRIS di Web Tracking, kirim WA barang siap diambil + disclaimer batas waktu. |
| `PENGEMBALIAN` | `BATAL` | Teknisi | Isi `ready_at = NOW()`, hitung `reminder_date` (H+4 kerja) & `pickup_deadline` (H+5 kerja, skip Minggu), kirim WA instruksi ambil barang kembali + disclaimer batas waktu. |
| `SUDAH_DIAMBIL` | `SELESAI`, `PENGEMBALIAN` | Admin / Kasir | Jika dari `SELESAI`, pastikan pembayaran sudah `PAID` (Cash/QRIS). Tutup tiket, tulis `status_logs`, kirim WA struk digital (jika berbayar) atau konfirmasi pengambilan. |
| `KEDALUWARSA` | `SELESAI`, `PENGEMBALIAN` | System (Cron H+5) | Ubah otomatis saat `CURRENT_DATE > pickup_deadline`, tulis `status_logs` (`actor_type = 'SYSTEM'`) sebagai catatan arsip hangus. |

## 3. Proteksi Konfirmasi Ganda (Atomic Update)
Untuk mencegah *race condition* antara klik tombol Customer di Web Tracking dan input manual Admin/Teknisi dari chat WA:

```sql
UPDATE service_orders
SET status = $1,            -- 'DISETUJUI' atau 'BATAL'
    approval_source = $2,   -- 'WEB' | 'MANUAL_WA' | 'AUTO_TIMEOUT'
    updated_at = NOW()
WHERE id = $3
  AND status = 'PEMBAHASAN_HARGA'
RETURNING *;
```

- Jika baris yang terpengaruh = `0`, backend **wajib** mengembalikan HTTP `409 Conflict` dengan pesan `"Status servis sudah dikonfirmasi sebelumnya"`.
- Frontend Web Tracking yang menerima `409` wajib langsung me-refresh data order dan menyembunyikan tombol Setuju/Batal.

## 4. Logika Penghitungan Hari Kerja (Skip Minggu)
Semua batas waktu operasional toko melewati hari Minggu menurut kalender `Asia/Jakarta` (WIB). Helper menghitung hari tanpa bergantung pada zona waktu server.

```ts
export function addWorkingDaysSkipSunday(startDate: Date, workingDays: number): Date {
  const weekday = new Intl.DateTimeFormat("en", { timeZone: "Asia/Jakarta", weekday: "short" });
  const date = new Date(startDate.getTime());
  let added = 0;
  while (added < workingDays) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (weekday.format(date) !== "Sun") {
      added++;
    }
  }
  return date;
}
```

### Penerapan Aturan Waktu
1. **Batas Konfirmasi Harga (3 Hari Kerja, Skip Minggu)**:
   - **H+2**: Jika `status = 'PEMBAHASAN_HARGA'`, `quote_reminder_sent = FALSE`, dan tanggal hari ini (WIB) `>= addWorkingDaysSkipSunday(quote_sent_at, 2)` -> kirim WA pengingat harga, set `quote_reminder_sent = TRUE`.
   - **H+3**: Jika `status = 'PEMBAHASAN_HARGA'` dan tanggal hari ini (WIB) `>= addWorkingDaysSkipSunday(quote_sent_at, 3)` -> ubah status ke `BATAL`, `approval_source = 'AUTO_TIMEOUT'`, tulis `status_logs` (`SYSTEM`), kirim notif real-time ke Teknisi.
2. **Batas Pengambilan Barang (5 Hari Kerja, Skip Minggu)**:
   - Saat status menjadi `SELESAI` atau `PENGEMBALIAN`, simpan:
     - `reminder_date = addWorkingDaysSkipSunday(ready_at, 4)` (format `YYYY-MM-DD` WIB)
     - `pickup_deadline = addWorkingDaysSkipSunday(ready_at, 5)` (format `YYYY-MM-DD` WIB)
   - **H+4**: Cron mencari order `SELESAI`/`PENGEMBALIAN` dengan `CURRENT_DATE >= reminder_date` dan `CURRENT_DATE <= pickup_deadline` serta `reminder_day4_sent = FALSE` -> kirim WA pengingat H-1, set `reminder_day4_sent = TRUE`.
   - **Lewat H+5**: Cron mencari order `SELESAI`/`PENGEMBALIAN` dengan `CURRENT_DATE > pickup_deadline` -> ubah status ke `KEDALUWARSA`, tulis `status_logs` (`SYSTEM`).
