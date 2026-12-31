import type { PoolClient } from "pg";
import type { VehicleSaleInput } from "./vehicle-sales";
import { centsToMoneyString, requireMoneyToCents } from "./money";

function dueDateFor(startDate: string, frequency: VehicleSaleInput["installmentFrequency"], index: number) {
  const [year, month, day] = startDate.split("-").map(Number);
  if (frequency === "weekly" || frequency === "biweekly") {
    const date = new Date(Date.UTC(year, month - 1, day + index * (frequency === "weekly" ? 7 : 14)));
    return date.toISOString().slice(0, 10);
  }

  const monthIndex = month - 1 + index;
  const targetYear = year + Math.floor(monthIndex / 12);
  const targetMonth = monthIndex % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(targetYear, targetMonth, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

export function buildInstallmentSchedule(sale: VehicleSaleInput) {
  if (sale.paymentMode !== "installments") return [];
  const remainingCents = requireMoneyToCents(sale.salePriceAmount, "Agreed sale price") -
    requireMoneyToCents(sale.downPaymentAmount, "Down payment");
  const installmentCount = sale.installmentCount || 0;
  const frequency = sale.installmentFrequency || "monthly";
  const firstDueDate = sale.firstInstallmentDate || sale.saleDate;
  const divisor = BigInt(installmentCount);
  const remainingAsBigInt = BigInt(remainingCents);
  const baseCents = Number(remainingAsBigInt / divisor);
  const extraCents = Number(remainingAsBigInt % divisor);

  return Array.from({ length: installmentCount }, (_, index) => ({
    installmentNumber: index + 1,
    dueDate: dueDateFor(firstDueDate, frequency, index),
    amount: centsToMoneyString(baseCents + (index < extraCents ? 1 : 0)),
  }));
}

/**
 * Save sale terms and create a schedule atomically with the vehicle transaction.
 * Paid-in-full terms are locked once recorded; installment terms lock after the first payment.
 */
export async function persistVehicleSale(
  client: PoolClient,
  vehicleId: string,
  sale: VehicleSaleInput,
  recordedBy: string,
) {
  const companyResult = await client.query<{
    id: string; name: string; address: string; contact_number: string; email: string; logo_url: string | null;
  }>(
    "SELECT id::text AS id, name, address, contact_number, email, logo_url FROM companies WHERE id=$1 AND is_active=TRUE",
    [sale.companyId],
  );
  const company = companyResult.rows[0];
  if (!company) throw new Error("The selected company is unavailable or inactive. Choose an active company.");

  const existingResult = await client.query<{
    payment_mode: string;
    company_id: string | null;
    sale_price_amount: string;
    sale_price_currency: string;
    down_payment_amount: string;
    installment_frequency: string | null;
    installment_count: number | null;
    first_installment_date: string | null;
    company_name_snapshot: string | null;
    sale_date: string;
  }>(
    "SELECT payment_mode, company_id::text AS company_id, company_name_snapshot, sale_price_amount::text AS sale_price_amount, sale_price_currency, " +
    "down_payment_amount::text AS down_payment_amount, installment_frequency, installment_count, " +
    "first_installment_date::text AS first_installment_date, sale_date::text AS sale_date " +
    "FROM vehicle_sales WHERE vehicle_id=$1 FOR UPDATE",
    [vehicleId],
  );
  const existing = existingResult.rows[0];
  const paymentResult = await client.query<{ count: string }>(
    "SELECT COUNT(*)::text AS count FROM vehicle_sale_payments WHERE vehicle_id=$1",
    [vehicleId],
  );
  const hasPayments = Number(paymentResult.rows[0]?.count || 0) > 0;

  if (existing && (hasPayments || existing.payment_mode === "paid_in_full")) {
    const unchanged =
      (existing.company_id === null || existing.company_id === sale.companyId) &&
      existing.payment_mode === sale.paymentMode &&
      requireMoneyToCents(existing.sale_price_amount, "Saved sale price") === requireMoneyToCents(sale.salePriceAmount, "Agreed sale price") &&
      existing.sale_price_currency.trim() === sale.salePriceCurrency &&
      requireMoneyToCents(existing.down_payment_amount, "Saved down payment") === requireMoneyToCents(sale.downPaymentAmount, "Down payment") &&
      (existing.installment_frequency || null) === sale.installmentFrequency &&
      (existing.installment_count ?? null) === (sale.paymentMode === "installments" ? sale.installmentCount : null) &&
      (existing.first_installment_date || null) === sale.firstInstallmentDate &&
      existing.sale_date === sale.saleDate;

    if (!unchanged) {
      throw new Error("This sale already has recorded payments. Its agreed price, down payment and installment schedule are locked to protect the payment history. Use the payment tracking workspace to record further payments.");
    }
  }

  await client.query(
    "INSERT INTO vehicle_sales (vehicle_id, company_id, company_name_snapshot, company_address_snapshot, company_contact_snapshot, company_email_snapshot, company_logo_snapshot, buyer_name, buyer_phone, buyer_email, sale_price_amount, sale_price_currency, sale_price_words, sale_date, agreement_file_name, payment_mode, down_payment_amount, installment_frequency, installment_count, first_installment_date) " +
    "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) " +
    "ON CONFLICT (vehicle_id) DO UPDATE SET company_id=EXCLUDED.company_id, company_name_snapshot=COALESCE(vehicle_sales.company_name_snapshot, EXCLUDED.company_name_snapshot), company_address_snapshot=COALESCE(vehicle_sales.company_address_snapshot, EXCLUDED.company_address_snapshot), company_contact_snapshot=COALESCE(vehicle_sales.company_contact_snapshot, EXCLUDED.company_contact_snapshot), company_email_snapshot=COALESCE(vehicle_sales.company_email_snapshot, EXCLUDED.company_email_snapshot), company_logo_snapshot=COALESCE(vehicle_sales.company_logo_snapshot, EXCLUDED.company_logo_snapshot), buyer_name=EXCLUDED.buyer_name, buyer_phone=EXCLUDED.buyer_phone, " +
    "buyer_email=EXCLUDED.buyer_email, sale_price_amount=EXCLUDED.sale_price_amount, " +
    "sale_price_currency=EXCLUDED.sale_price_currency, sale_price_words=EXCLUDED.sale_price_words, sale_date=EXCLUDED.sale_date, " +
    "agreement_file_name=EXCLUDED.agreement_file_name, payment_mode=EXCLUDED.payment_mode, " +
    "down_payment_amount=EXCLUDED.down_payment_amount, installment_frequency=EXCLUDED.installment_frequency, " +
    "installment_count=EXCLUDED.installment_count, first_installment_date=EXCLUDED.first_installment_date, updated_at=NOW()",
    [
      vehicleId, sale.companyId, company.name, company.address, company.contact_number, company.email, company.logo_url,
      sale.buyerName, sale.buyerPhone, sale.buyerEmail, sale.salePriceAmount,
      sale.salePriceCurrency, sale.salePriceWords, sale.saleDate, sale.agreementFilename, sale.paymentMode,
      sale.downPaymentAmount, sale.installmentFrequency, sale.installmentCount, sale.firstInstallmentDate,
    ],
  );

  if (hasPayments) return;

  await client.query("DELETE FROM vehicle_sale_installments WHERE vehicle_id=$1", [vehicleId]);

  if (sale.paymentMode !== "installments") return;

  const schedule = buildInstallmentSchedule(sale);
  for (const item of schedule) {
    await client.query(
      "INSERT INTO vehicle_sale_installments (vehicle_id, installment_number, due_date, amount) VALUES ($1,$2,$3,$4)",
      [vehicleId, item.installmentNumber, item.dueDate, item.amount],
    );
  }

  if (requireMoneyToCents(sale.downPaymentAmount, "Down payment") > 0) {
    await client.query(
      "INSERT INTO vehicle_sale_payments (vehicle_id, payment_type, amount, currency, paid_on, method, reference, notes, recorded_by) " +
      "VALUES ($1,'down_payment',$2,$3,$4,$5,$6,$7,$8)",
      [
        vehicleId, sale.downPaymentAmount, sale.salePriceCurrency, sale.saleDate,
        sale.downPaymentMethod, sale.downPaymentReference, "Initial down payment recorded with sale.", recordedBy,
      ],
    );
  }
}
