import { apiData, apiRoute, requireStaff } from "@/lib/orders/http";
import { allocateOrderTicket, signPhotoTicket } from "@/lib/orders/photo-ticket";
import { adminClient } from "@/lib/supabase/admin";

export function POST() {
  return apiRoute(async () => {
    const staff = await requireStaff(["ADMIN"]);
    const ticket = await allocateOrderTicket(adminClient());
    return apiData(signPhotoTicket(ticket, staff.id), 201);
  });
}
