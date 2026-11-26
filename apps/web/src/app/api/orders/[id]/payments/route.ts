import { apiRoute } from "../../../../../lib/orders/http";
import { recordPayment } from "../../../../../lib/payments/pos";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return apiRoute(async () => recordPayment(request, (await params).id));
}
