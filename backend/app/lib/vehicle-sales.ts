export type VehicleSaleInput = {
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string | null;
  salePriceAmount: number;
  salePriceCurrency: string;
  saleDate: string;
};

function field(form: FormData, name: string, maximum: number) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim().slice(0, maximum) : "";
}

export function parseVehicleSale(form: FormData, status: string): VehicleSaleInput | null {
  if (status !== "sold") return null;

  const buyerName = field(form, "sale_buyer_name", 160);
  const buyerPhone = field(form, "sale_buyer_phone", 40);
  const buyerEmail = field(form, "sale_buyer_email", 254);
  const priceRaw = field(form, "sale_price_amount", 20);
  const salePriceAmount = priceRaw ? Number(priceRaw) : Number.NaN;
  const salePriceCurrency = (field(form, "sale_price_currency", 3) || "RWF").toUpperCase();
  const saleDate = field(form, "sale_date", 10);

  if (!buyerName) throw new Error("Buyer full name is required.");
  if (!/^[+0-9][0-9\s().-]{5,39}$/.test(buyerPhone)) throw new Error("Enter a valid buyer contact number.");
  if (buyerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
    throw new Error("Enter a valid buyer email address or leave it empty.");
  }
  if (!priceRaw || !Number.isFinite(salePriceAmount) || salePriceAmount < 0) {
    throw new Error("Enter a valid actual sale price.");
  }
  if (!/^[A-Z]{3}$/.test(salePriceCurrency)) throw new Error("Choose a valid sale price currency.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(saleDate)) throw new Error("A valid date of sale is required.");
  const parsedDate = new Date(saleDate + "T00:00:00.000Z");
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== saleDate) {
    throw new Error("Enter a valid date of sale.");
  }

  return {
    buyerName,
    buyerPhone,
    buyerEmail: buyerEmail || null,
    salePriceAmount,
    salePriceCurrency,
    saleDate,
  };
}
