import { apiRoute } from "../../../../../lib/orders/http";
import { submitQuote } from "../../../../../lib/orders/mutations";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return apiRoute(async () => submitQuote(request, (await params).id));
}
