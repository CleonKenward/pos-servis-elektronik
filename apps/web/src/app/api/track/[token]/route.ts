import { getTrackingResponse } from "../../../../lib/orders/queries";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return getTrackingResponse(token);
}
