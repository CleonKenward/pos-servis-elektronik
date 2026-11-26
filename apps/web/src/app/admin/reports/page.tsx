import { formatJakartaDate } from "@/lib/orders/helpers";
import { DailyReportView } from "./report-view";

export const dynamic = "force-dynamic";

export default function ReportsPage() {
  return <DailyReportView initialDate={formatJakartaDate(new Date())} />;
}
