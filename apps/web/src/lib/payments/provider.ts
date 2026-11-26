export type QrisQuote = {
  mode: "static";
  image_url: string;
  amount: number;
};

interface PaymentProvider {
  quote(amount: number): QrisQuote;
}

const staticQrisProvider: PaymentProvider = {
  quote: (amount) => ({
    mode: "static",
    image_url: process.env.QRIS_IMAGE_URL?.trim() || "/images/qris-toko.png",
    amount,
  }),
};

export function getPaymentProvider(): PaymentProvider {
  const mode = process.env.QRIS_MODE?.trim() || "static";
  if (mode !== "static") throw new Error("QRIS_MODE harus bernilai static.");
  return staticQrisProvider;
}
