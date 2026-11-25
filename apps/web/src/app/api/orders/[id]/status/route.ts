import { apiRoute } from "../../../../../lib/orders/http";
import { changeStatus } from "../../../../../lib/orders/mutations";

export function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return apiRoute(async () => changeStatus(request, (await params).id));
}
