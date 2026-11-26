import { apiRoute } from "../../../../../lib/orders/http";
import { uploadQrisProof } from "../../../../../lib/payments/proofs";

export function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  return apiRoute(async () => uploadQrisProof(request, (await params).token));
}
