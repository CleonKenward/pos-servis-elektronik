import { apiRoute } from "../../../../lib/orders/http";
import { getOrder } from "../../../../lib/orders/queries";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return apiRoute(() => getOrder(id));
}
