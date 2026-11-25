import { DisconnectReason, makeWASocket, useMultiFileAuthState } from "@whiskeysockets/baileys";
import qrcode from "qrcode-terminal";
import type { WhatsAppQueue } from "./queue.js";

export type WhatsAppStatus = "connected" | "connecting" | "qr_required" | "disconnected";

export function startWhatsApp(queue: WhatsAppQueue) {
  let status: WhatsAppStatus = "connecting";
  let auth: Awaited<ReturnType<typeof useMultiFileAuthState>> | undefined;
  let socket: ReturnType<typeof makeWASocket> | undefined;
  let reconnectTimer: NodeJS.Timeout | undefined;
  let reconnectDelay = 1_000;
  let stopped = false;

  function scheduleReconnect() {
    reconnectTimer = setTimeout(() => {
      reconnectTimer = undefined;
      void connect();
    }, reconnectDelay);
    reconnectDelay = Math.min(reconnectDelay * 2, 30_000);
  }

  async function connect() {
    status = "connecting";
    try {
      auth ??= await useMultiFileAuthState("./auth_info");
      if (stopped) return;

      const { state, saveCreds } = auth;
      const current = makeWASocket({
        auth: state,
        markOnlineOnConnect: false,
        syncFullHistory: false,
      });
      socket = current;
      current.ev.on("creds.update", () => {
        void saveCreds().catch((error: unknown) => {
          console.error("Gagal menyimpan sesi WhatsApp.", error);
        });
      });
      current.ev.on("connection.update", ({ connection, qr, lastDisconnect }) => {
        if (stopped || socket !== current) return;

        if (connection === "close") {
          status = "disconnected";
          socket = undefined;
          queue.setSender();
          const error = lastDisconnect?.error;
          const statusCode = error && "output" in error ? error.output.statusCode : undefined;
          if (statusCode === DisconnectReason.loggedOut) {
            console.warn("Sesi WhatsApp telah keluar. Siapkan sesi baru lalu mulai ulang layanan.");
            return;
          }
          scheduleReconnect();
        } else if (connection === "open") {
          status = "connected";
          reconnectDelay = 1_000;
          queue.setSender(async ({ phone, message }) => {
            await current.sendMessage(`${phone}@s.whatsapp.net`, { text: message });
          });
          console.info("WhatsApp terhubung.");
        } else if (qr) {
          status = "qr_required";
          console.info("Pindai QR dengan akun WhatsApp toko.");
          qrcode.generate(qr, { small: true });
        }
      });
    } catch (error) {
      if (stopped) return;
      status = "disconnected";
      console.error("Gagal membuka koneksi WhatsApp.", error);
      scheduleReconnect();
    }
  }

  void connect();
  return {
    getStatus: () => status,
    close() {
      stopped = true;
      status = "disconnected";
      clearTimeout(reconnectTimer);
      queue.setSender();
      void socket?.end(undefined);
    },
  };
}
