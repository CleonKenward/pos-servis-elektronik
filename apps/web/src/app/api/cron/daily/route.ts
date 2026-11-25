import { timingSafeEqual } from "node:crypto";
import { runDailyCron } from "../../../../lib/cron/daily";
import { dailyCronOperations } from "../../../../lib/cron/daily-operations";
import { apiData, ApiError, apiRoute } from "../../../../lib/orders/http";

export async function POST(request: Request): Promise<Response> {
  return apiRoute(async () => {
    const secret = process.env.CRON_SECRET?.trim();
    if (!secret) throw new Error("CRON_SECRET belum dikonfigurasi.");

    const expected = Buffer.from(`Bearer ${secret}`);
    const authorization = Buffer.from(request.headers.get("Authorization") ?? "");
    if (authorization.length !== expected.length || !timingSafeEqual(authorization, expected)) {
      throw new ApiError(401, "UNAUTHORIZED", "Kredensial cron tidak valid.");
    }

    return apiData(await runDailyCron(new Date(), dailyCronOperations(request.url)));
  });
}
