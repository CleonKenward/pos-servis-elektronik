import { StaffOrderDetail } from "@/components/staff/order-detail";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <StaffOrderDetail id={(await params).id} role="technician" />;
}
