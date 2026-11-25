import { apiRoute } from "../../../../lib/orders/http";
import { getTrackedOrder } from "../../../../lib/orders/queries";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return apiRoute(() => getTrackedOrder(token));
}
