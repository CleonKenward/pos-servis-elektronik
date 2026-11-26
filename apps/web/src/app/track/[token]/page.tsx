import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTrackingResponse } from "@/lib/orders/queries";
import { TrackingView, type TrackedOrder } from "./tracking-view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Pantau Servis",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function TrackingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // Use the GET endpoint's response directly for the initial render, without an HTTP self-request.
  const response = await getTrackingResponse(token);
  if (response.status === 404) notFound();
  if (!response.ok) {
    return (
      <main className="tracking-shell">
        <section className="tracking-card">
          <h1>Tiket belum bisa dimuat</h1>
          <p>Layanan sedang bermasalah. Muat ulang halaman untuk mencoba lagi.</p>
        </section>
      </main>
    );
  }

  const { data }: { data: TrackedOrder } = await response.json();
  return <TrackingView key={token} token={token} initialOrder={data} shopName={process.env.SHOP_NAME?.trim() || "Servis Elektronik"} />;
}
