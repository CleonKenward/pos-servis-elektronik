import { apiRoute } from "../../../../../lib/orders/http";
import { confirmTrackedOrder } from "../../../../../lib/orders/mutations";

export function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  return apiRoute(async () => confirmTrackedOrder(request, (await params).token));
}
