import { apiRoute } from "../../../../lib/orders/http";
import { getDailyReport } from "../../../../lib/payments/reports";

export function GET(request: Request) {
  return apiRoute(() => getDailyReport(request));
}
