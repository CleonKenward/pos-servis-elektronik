"use client";

import imageCompression from "browser-image-compression";

import { photoByteLimit } from "./limits";

export async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) throw new Error("Pilih file gambar.");
  const canvas = document.createElement("canvas");
  const options = { maxWidthOrHeight: 1080, maxSizeMB: 0.28, initialQuality: 0.75, useWebWorker: true };
  let webp: File | undefined;
  if (canvas.toDataURL("image/webp").startsWith("data:image/webp")) {
    // The worker and the page can expose different encoders.
    webp = await imageCompression(file, { ...options, fileType: "image/webp" }).catch(() => undefined);
  }
  if (webp?.type === "image/webp" && webp.size > 0 && webp.size < photoByteLimit) return webp;
  const result = await imageCompression(file, { ...options, fileType: "image/jpeg" });
  if (!result.size || result.size >= photoByteLimit || result.type !== "image/jpeg") {
    throw new Error("Foto belum bisa dikompres di bawah 300 KB. Pilih foto lain.");
  }
  return result;
}
