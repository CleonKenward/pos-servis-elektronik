import { timingSafeEqual } from "node:crypto";
import express, { type NextFunction, type Request, type Response } from "express";
import type { OutgoingMessage, WhatsAppQueue } from "./queue.js";
import type { WhatsAppStatus } from "./whatsapp.js";

function isOutgoingMessage(body: unknown): body is OutgoingMessage {
  return typeof body === "object" && body !== null
    && "phone" in body && typeof body.phone === "string" && /^628\d{7,12}$/.test(body.phone)
    && "message" in body && typeof body.message === "string" && body.message.trim().length > 0;
}

export function createBotApp(
  apiKey: string,
  getStatus: () => WhatsAppStatus,
  queue: WhatsAppQueue,
) {
  const app = express();
  const expectedKey = Buffer.from(apiKey);
  app.disable("x-powered-by");
  app.use((request, response, next) => {
    const suppliedKey = Buffer.from(request.get("x-api-key") ?? "");
    if (suppliedKey.length !== expectedKey.length || !timingSafeEqual(suppliedKey, expectedKey)) {
      response.status(401).json({ error: "API key tidak valid." });
      return;
    }
    next();
  });

  app.get("/health", (_request, response) => {
    response.json({ status: getStatus() });
  });

  app.post("/send", express.json({ limit: "32kb" }), (request, response) => {
    const payload: unknown = request.body;
    if (!isOutgoingMessage(payload)) {
      response.status(400).json({ error: "Nomor WhatsApp 628… dan pesan wajib diisi." });
      return;
    }
    if (!queue.enqueue(payload)) {
      response.status(503).json({ error: "WhatsApp belum terhubung atau antrean pengiriman penuh." });
      return;
    }
    response.status(202).json({ status: "queued" });
  });

  app.use((error: unknown, _request: Request, response: Response, next: NextFunction) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    if (typeof error === "object" && error !== null && "status" in error) {
      if (error.status === 413) {
        response.status(413).json({ error: "Isi permintaan terlalu besar." });
        return;
      }
      if (error.status === 400 || error.status === 415) {
        response.status(error.status).json({ error: "Isi permintaan harus berupa JSON yang valid." });
        return;
      }
    }
    console.error("Permintaan ke layanan WhatsApp gagal.", error);
    response.status(500).json({ error: "Layanan WhatsApp gagal memproses permintaan." });
  });

  return app;
}
