"use client";

import { browserClient } from "../supabase/browser";
import { photoByteLimit } from "./compressImage";

export async function uploadOrderPhoto(file: File, ticketCode: string, timestamp: number, index: number) {
  if (!file.size || file.size >= photoByteLimit || !["image/webp", "image/jpeg"].includes(file.type)) {
    throw new Error("Gunakan foto WebP atau JPEG yang sudah dikompres.");
  }
  const bucket = browserClient().storage.from("order-photos");
  const extension = file.type === "image/webp" ? "webp" : "jpg";
  const path = `orders/${ticketCode}/${timestamp}_${index}.${extension}`;
  const { error } = await bucket.upload(path, file, { contentType: file.type, upsert: false });
  if (error && error.statusCode !== "409") throw new Error("Foto belum berhasil diunggah. Coba lagi.");
  return bucket.getPublicUrl(path).data.publicUrl;
}
