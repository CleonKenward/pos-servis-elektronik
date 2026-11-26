import { apiData, apiRoute, requireStaff } from "@/lib/orders/http";

export function GET() {
  return apiRoute(async () => {
    await requireStaff(["ADMIN"]);
    const base = process.env.WA_BOT_URL?.trim();
    const key = process.env.WA_BOT_API_KEY?.trim();
    if (!base || !key) return apiData({ online: false });

    try {
      const response = await fetch(`${base.replace(/\/+$/, "")}/health`, {
        headers: { "x-api-key": key }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3000),
      });
      return apiData({ online: response.ok && (await response.json()).status === "connected" });
    } catch {
      return apiData({ online: false });
    }
  });
}
