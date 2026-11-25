import { apiRoute } from "../../../lib/orders/http";
import { createOrder } from "../../../lib/orders/mutations";
import { listOrders } from "../../../lib/orders/queries";

export function GET(request: Request) {
  return apiRoute(() => listOrders(request));
}

export function POST(request: Request) {
  return apiRoute(() => createOrder(request));
}
