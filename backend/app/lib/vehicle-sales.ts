import { centsToMoneyString, MAX_MONEY_CENTS, parseMoneyToCents } from "./money";
import { amountToWords } from "./money-words";

export type PaymentMethod =
  | "cash"
  | "bank_transfer"
  | "mobile_money"
  | "card"
  | "cheque"
  | "other";

export type VehicleSaleInput = {
  companyId: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string | null;
  salePriceAmount: string;
  salePriceWords: string;
  salePriceCurrency: string;
  saleDate: string;
  paymentMode: "paid_in_full" | "installments";
  downPaymentAmount: string;
  downPaymentMethod: PaymentMethod;
  downPaymentReference: string | null;
  installmentFrequency: "weekly" | "biweekly" | "monthly" | null;
  installmentCount: number | null;
  firstInstallmentDate: string | null;
  agreementFilename: string;
};

function field(form: FormData, name: string, maximum: number) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim().slice(0, maximum) : "";
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

const paymentMethods = ["cash", "bank_transfer", "mobile_money", "card", "cheque", "other"];

export function parseVehicleSale(form: FormData, status: string): Omit<VehicleSaleInput, "agreementFilename"> | null {
  if (status !== "sold") return null;

  const companyId = field(form, "sale_company_id", 36);
  const buyerName = field(form, "sale_buyer_name", 160);
  const buyerPhone = field(form, "sale_buyer_phone", 40);
  const buyerEmail = field(form, "sale_buyer_email", 254);
  const priceRaw = field(form, "sale_price_amount", 20);
  const salePriceCents = priceRaw ? parseMoneyToCents(priceRaw) : null;
  const salePriceCurrency = (field(form, "sale_price_currency", 3) || "RWF").toUpperCase();
  const saleDate = field(form, "sale_date", 10);
  const paymentMode = field(form, "sale_payment_mode", 20) || "paid_in_full";
  const downPaymentRaw = field(form, "sale_down_payment_amount", 20);
  const downPaymentCents = paymentMode === "installments"
    ? (downPaymentRaw ? parseMoneyToCents(downPaymentRaw) : 0)
    : 0;
  const downPaymentMethod = (field(form, "sale_down_payment_method", 24) || "cash") as PaymentMethod;
  const downPaymentReference = field(form, "sale_down_payment_reference", 120) || null;
  const installmentFrequencyRaw = field(form, "sale_installment_frequency", 16);
  const installmentCountRaw = field(form, "sale_installment_count", 3);
  const installmentCount = paymentMode === "installments" ? Number(installmentCountRaw) : null;
  const firstInstallmentDateRaw = field(form, "sale_first_installment_date", 10);
  const installmentFrequency = paymentMode === "installments"
    ? installmentFrequencyRaw as "weekly" | "biweekly" | "monthly"
    : null;
  const firstInstallmentDate = paymentMode === "installments" ? firstInstallmentDateRaw : null;

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(companyId)) throw new Error("Choose the company issuing this sale agreement.");
  if (!buyerName) throw new Error("Buyer full name is required.");
  if (!/^[+0-9][0-9\s().-]{5,39}$/.test(buyerPhone)) throw new Error("Enter a valid buyer contact number.");
  if (buyerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
    throw new Error("Enter a valid buyer email address or leave it empty.");
  }
  if (!priceRaw || salePriceCents === null || salePriceCents <= 0 || salePriceCents > MAX_MONEY_CENTS) {
    throw new Error("Enter a valid agreed sale price with up to two decimal places.");
  }
  if (!/^[A-Z]{3}$/.test(salePriceCurrency)) throw new Error("Choose a valid sale price currency.");
  if (!validDate(saleDate)) throw new Error("Enter a valid date of sale.");
  if (paymentMode !== "paid_in_full" && paymentMode !== "installments") {
    throw new Error("Choose paid in full or installment payments.");
  }

  if (paymentMode === "installments") {
    if (downPaymentCents === null || downPaymentCents < 0 ||
      downPaymentCents > MAX_MONEY_CENTS || downPaymentCents >= salePriceCents) {
      throw new Error("The down payment must be at least zero and less than the agreed sale price.");
    }
    const remainingCents = salePriceCents - downPaymentCents;
    if (installmentCount === null || !Number.isInteger(installmentCount) || remainingCents < installmentCount) {
      throw new Error("The remaining balance must be at least 0.01 per scheduled installment. Reduce the installment count or down payment.");
    }
    if (!paymentMethods.includes(downPaymentMethod)) throw new Error("Choose a valid down payment method.");
    if (!["weekly", "biweekly", "monthly"].includes(installmentFrequencyRaw)) {
      throw new Error("Choose weekly, biweekly or monthly installments.");
    }
    if (installmentCount < 1 || installmentCount > 120) {
      throw new Error("Choose between 1 and 120 installments.");
    }
    if (!validDate(firstInstallmentDateRaw) || firstInstallmentDateRaw < saleDate) {
      throw new Error("The first installment date must be on or after the sale date.");
    }
  }

  const normalizedDownPaymentCents = downPaymentCents ?? 0;

  return {
    companyId,
    buyerName,
    buyerPhone,
    buyerEmail: buyerEmail || null,
    salePriceAmount: centsToMoneyString(salePriceCents),
    salePriceWords: amountToWords(centsToMoneyString(salePriceCents), salePriceCurrency),
    salePriceCurrency,
    saleDate,
    paymentMode,
    downPaymentAmount: centsToMoneyString(normalizedDownPaymentCents),
    downPaymentMethod,
    downPaymentReference,
    installmentFrequency,
    installmentCount,
    firstInstallmentDate,
  };
}
