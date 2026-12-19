import { TrackingUnavailable } from "./tracking-shell";

export default function TrackingNotFound() {
  return (
    <TrackingUnavailable
      title="Tiket servis tidak ditemukan"
      description="Buka kembali tautan dari pesan WhatsApp toko. Jika tautan masih tidak berfungsi, hubungi toko untuk meminta tautan yang benar."
    />
  );
}
