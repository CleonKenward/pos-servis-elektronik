import "server-only";
import { normalizePhoneWa } from "../orders/helpers";

export interface WhatsAppProvider {
  send(phone: string, message: string): Promise<void>;
}

function normalizeRecipient(phone: string): string {
  const normalized = normalizePhoneWa(phone);
  if (!normalized) throw new Error("Nomor tujuan WhatsApp tidak valid.");
  return normalized;
}

export class MockWhatsAppProvider implements WhatsAppProvider {
  async send(phone: string, message: string): Promise<void> {
    console.info("[WhatsApp mock]", { phone: normalizeRecipient(phone), message });
  }
}

export class BaileysHttpProvider implements WhatsAppProvider {
  constructor(private readonly botUrl: string, private readonly apiKey: string) {}

  async send(phone: string, message: string): Promise<void> {
    const response = await fetch(`${this.botUrl.replace(/\/+$/, "")}/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": this.apiKey },
      body: JSON.stringify({ phone: normalizeRecipient(phone), message }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error(`WA Bot mengembalikan HTTP ${response.status}.`);
  }
}

function getWhatsAppProvider(): WhatsAppProvider {
  const provider = process.env.WA_PROVIDER?.trim();
  if (!provider || provider === "mock") return new MockWhatsAppProvider();
  if (provider !== "baileys") throw new Error("WA_PROVIDER harus bernilai mock atau baileys.");

  const botUrl = process.env.WA_BOT_URL?.trim();
  const apiKey = process.env.WA_BOT_API_KEY?.trim();
  if (!botUrl || !apiKey) throw new Error("WA_BOT_URL dan WA_BOT_API_KEY harus diisi.");
  return new BaileysHttpProvider(botUrl, apiKey);
}

export async function sendWhatsApp(
  phone: string,
  message: string,
  context: { event: string; ticketCode: string },
): Promise<boolean> {
  try {
    await getWhatsAppProvider().send(phone, message);
    return true;
  } catch (error) {
    console.error("Pengiriman WhatsApp gagal.", context, error);
    return false;
  }
}

export function buildTrackingUrl(trackingToken: string, requestUrl: string): string {
  const baseUrl = process.env.WEB_APP_URL?.trim() || requestUrl;
  return new URL(`/track/${encodeURIComponent(trackingToken)}`, baseUrl).toString();
}
