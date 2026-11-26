import { randomUUID } from "node:crypto";
import { photoByteLimit } from "../media/limits";
import { ApiError, apiData, parseTrackingToken } from "../orders/http";
import { adminClient } from "../supabase/admin";
import { throwPaymentError } from "./pos";
import { getPaymentProvider } from "./provider";

export const proofBucket = "qris-proofs";

async function readProof(request: Request) {
  const contentType = request.headers.get("content-type");
  const extension = contentType === "image/webp" ? "webp" : contentType === "image/jpeg" ? "jpg" : null;
  if (!request.body || !extension || !contentType) {
    throw new ApiError(400, "INVALID_IMAGE", "Kirim bukti pembayaran dalam format WebP atau JPEG.");
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    if (Number(request.headers.get("content-length")) >= photoByteLimit) {
      throw new ApiError(413, "IMAGE_TOO_LARGE", "Ukuran bukti pembayaran harus di bawah 300 KB.");
    }
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size >= photoByteLimit) {
        throw new ApiError(413, "IMAGE_TOO_LARGE", "Ukuran bukti pembayaran harus di bawah 300 KB.");
      }
      chunks.push(value);
    }
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }

  const bytes = Buffer.concat(chunks, size);
  const isImage = extension === "webp"
    ? bytes.length >= 16 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP"
    : bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (!isImage) throw new ApiError(400, "INVALID_IMAGE", "Isi file bukti pembayaran tidak cocok dengan format gambar.");

  return { bytes, contentType, extension };
}

export async function uploadQrisProof(request: Request, tokenParam: string): Promise<Response> {
  const token = parseTrackingToken(tokenParam);
  const db = adminClient();
  const { data: order, error: lookupError } = await db.from("service_orders")
    .select("ticket_code, status, payment_status, pending:payments(status)")
    .eq("tracking_token", token).eq("pending.method", "QRIS").eq("pending.status", "PENDING")
    .limit(1, { referencedTable: "pending" }).maybeSingle();
  if (lookupError) throw lookupError;
  if (!order) throw new ApiError(404, "NOT_FOUND", "Tiket servis tidak ditemukan.");
  if (order.status !== "SELESAI" || order.payment_status !== "UNPAID") {
    throw new ApiError(409, "CONFLICT", "Tiket ini tidak lagi menerima bukti pembayaran.");
  }
  if (order.pending.length) {
    throw new ApiError(409, "CONFLICT", "Bukti QRIS sudah menunggu verifikasi kasir.");
  }
  getPaymentProvider();

  const { bytes, contentType, extension } = await readProof(request);
  const path = `orders/${order.ticket_code}/${randomUUID()}.${extension}`;
  const storage = db.storage.from(proofBucket);
  const { error: uploadError } = await storage.upload(path, bytes, { contentType, upsert: false });
  if (uploadError) throw uploadError;

  const { error, status } = await db.rpc("submit_qris_proof", { p_tracking_token: token, p_proof_path: path });
  if (error) {
    // A SQL error confirms that the write rolled back. A transport error can hide a commit.
    if (status > 0 && /^[0-9A-Z]{5}$/.test(error.code)) {
      const { error: cleanupError } = await storage.remove([path]);
      if (cleanupError) console.error("Gagal menghapus unggahan QRIS yang ditolak", cleanupError.message);
    }
    throwPaymentError(error);
  }
  return apiData({ status: "PENDING" }, 201);
}
