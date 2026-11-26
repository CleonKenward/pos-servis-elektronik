import { ApiError, apiData, requireStaff } from "../orders/http";
import { adminClient } from "../supabase/admin";

export type DailyReport = {
  date: string;
  totalCash: number;
  totalQris: number;
  totalRevenue: number;
  ordersReceived: number;
  ordersCompleted: number;
  ordersPickedUp: number;
  ordersCompletedOrPickedUp: number;
  transactions: {
    id: string;
    order_id: string;
    ticket_code: string;
    device_name: string;
    customer_name: string;
    method: "CASH" | "QRIS";
    amount: number;
    paid_at: string;
  }[];
};

export async function getDailyReport(request: Request): Promise<Response> {
  await requireStaff(["ADMIN"]);
  const date = new URL(request.url).searchParams.get("date");
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith("0000")) {
    throw new ApiError(400, "INVALID_DATE", "Pilih tanggal yang valid dengan format YYYY-MM-DD.");
  }
  const day = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== date) {
    throw new ApiError(400, "INVALID_DATE", "Pilih tanggal yang valid dengan format YYYY-MM-DD.");
  }

  const { data, error } = await adminClient().rpc("daily_pos_report", { p_date: date });
  if (error) throw error;
  return apiData(data);
}
