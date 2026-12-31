import { NextRequest } from "next/server";
import type { QueryResultRow } from "pg";
import { getPool } from "../../../../../lib/db";
import { readAdminSession } from "../../../../../lib/admin-auth";
import { jsonResponse } from "../../../../../lib/http";
import { readVehicleImage } from "../../../../../lib/vehicle-uploads";
import { generatePaymentReceiptPdf, type PaymentReceiptPdfData, type ReceiptAllocation } from "../../../../../lib/pdf-documents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ paymentId: string }>;
};

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function moneyToCents(value: string) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value).trim());
  if (!match) throw new Error("A saved payment amount is invalid and cannot be printed on a receipt.");
  return BigInt(match[1]) * BigInt(100) + BigInt((match[2] || "").padEnd(2, "0") || "0");
}

function centsToMoneyString(value: bigint) {
  const sign = value < BigInt(0) ? "-" : "";
  const absolute = value < BigInt(0) ? -value : value;
  return sign + (absolute / BigInt(100)).toString() + "." + (absolute % BigInt(100)).toString().padStart(2, "0");
}

export async function GET(request: NextRequest, context: RouteContext) {
  if (!readAdminSession(request)) {
    return jsonResponse(request, { message: "Admin authentication required." }, 401);
  }

  const { paymentId } = await context.params;
  if (!isUuid(paymentId)) return jsonResponse(request, { message: "Invalid payment ID." }, 400);

  try {
    const result = await getPool().query<QueryResultRow>(
      "SELECT COALESCE(s.company_name_snapshot, 'AutoNation Rwanda') AS company_name, COALESCE(s.company_address_snapshot, 'Not configured') AS company_address, COALESCE(s.company_contact_snapshot, 'Not configured') AS company_contact_number, COALESCE(s.company_email_snapshot, 'Not configured') AS company_email, s.company_logo_snapshot AS company_logo_url, " +
      "p.id::text AS payment_id, p.payment_type, p.amount::text AS amount, p.currency, " +
      "p.paid_on::text AS paid_on, p.method, p.reference, p.notes, p.recorded_by, p.created_at::text AS created_at, " +
      "s.buyer_name, s.buyer_phone, s.buyer_email, s.sale_price_amount::text AS sale_price_amount, " +
      "s.sale_price_currency, s.payment_mode, s.sale_date::text AS sale_date, s.down_payment_amount::text AS down_payment_amount, " +
      "s.installment_frequency, s.installment_count, s.first_installment_date::text AS first_installment_date, " +
      "(SELECT dp.method FROM vehicle_sale_payments dp WHERE dp.vehicle_id=s.vehicle_id AND dp.payment_type='down_payment' ORDER BY dp.created_at, dp.id LIMIT 1) AS down_payment_method, " +
      "(SELECT dp.reference FROM vehicle_sale_payments dp WHERE dp.vehicle_id=s.vehicle_id AND dp.payment_type='down_payment' ORDER BY dp.created_at, dp.id LIMIT 1) AS down_payment_reference, " +
      "v.make, v.model, v.trim, v.model_year, v.vehicle_identifier, v.chassis_number, " +
      "COALESCE((SELECT SUM(previous.amount)::text FROM vehicle_sale_payments previous " +
      "WHERE previous.vehicle_id=p.vehicle_id AND (previous.created_at < p.created_at OR (previous.created_at = p.created_at AND previous.id < p.id))), '0.00') AS previous_paid_amount, " +
      "COALESCE((SELECT SUM(current_amount.amount)::text FROM vehicle_sale_payments current_amount " +
      "WHERE current_amount.vehicle_id=p.vehicle_id AND (current_amount.created_at < p.created_at OR (current_amount.created_at = p.created_at AND current_amount.id <= p.id))), '0.00') AS collected_to_date, " +
      "COALESCE((SELECT json_agg(json_build_object('installment_number', i.installment_number, 'due_date', i.due_date::text, " +
      "'scheduled_amount', i.amount::text, 'applied_amount', a.amount::text, " +
      "'balance_after', (i.amount - COALESCE((SELECT SUM(allocation.amount) " +
      "FROM vehicle_sale_payment_allocations allocation " +
      "INNER JOIN vehicle_sale_payments allocation_payment ON allocation_payment.id=allocation.payment_id " +
      "WHERE allocation.installment_id=i.id AND (allocation_payment.created_at < p.created_at OR " +
      "(allocation_payment.created_at = p.created_at AND allocation_payment.id <= p.id))),0))::numeric(14,2)::text) " +
      "ORDER BY i.installment_number) " +
      "FROM vehicle_sale_payment_allocations a INNER JOIN vehicle_sale_installments i ON i.id=a.installment_id " +
      "WHERE a.payment_id=p.id), '[]'::json) AS allocations " +
      "FROM vehicle_sale_payments p " +
      "INNER JOIN vehicle_sales s ON s.vehicle_id=p.vehicle_id " +
      "INNER JOIN vehicles v ON v.id=p.vehicle_id " +
      "LEFT JOIN companies c ON c.id=s.company_id " +
      "WHERE p.id=$1 LIMIT 1",
      [paymentId],
    );
    if (!result.rowCount) return jsonResponse(request, { message: "Payment record not found." }, 404);

    const row = result.rows[0];
    if (row.payment_type !== "down_payment" && row.payment_type !== "installment") {
      return jsonResponse(request, { message: "This payment type does not have an installment receipt." }, 409);
    }

    const saleCents = moneyToCents(row.sale_price_amount);
    const collectedCents = moneyToCents(row.collected_to_date);
    const rawAllocations = Array.isArray(row.allocations)
      ? row.allocations as ReceiptAllocation[]
      : typeof row.allocations === "string"
        ? JSON.parse(row.allocations) as ReceiptAllocation[]
        : [];
    const allocations = rawAllocations.map((item) => ({
      installment_number: Number(item.installment_number),
      due_date: String(item.due_date),
      scheduled_amount: String(item.scheduled_amount),
      applied_amount: String(item.applied_amount),
      balance_after: String(item.balance_after),
    }));
    const receiptDate = String(row.paid_on).replace(/-/g, "");
    const receiptNumber = "AN-RCP-" + receiptDate + "-" + String(row.payment_id).slice(0, 8).toUpperCase();

    const logoFilename = typeof row.company_logo_url === "string" ? String(row.company_logo_url).split("/").pop() : "";
    const logoFile = logoFilename ? await readVehicleImage(logoFilename) : null;
    const pdfData: PaymentReceiptPdfData = {
      company_name: String(row.company_name),
      company_address: String(row.company_address),
      company_contact_number: String(row.company_contact_number),
      company_email: String(row.company_email),
      company_logo: logoFile?.buffer || null,
      payment_id: String(row.payment_id),
      payment_type: row.payment_type,
      amount: String(row.amount),
      currency: String(row.currency).trim(),
      paid_on: String(row.paid_on),
      method: String(row.method),
      reference: row.reference ? String(row.reference) : null,
      notes: row.notes ? String(row.notes) : null,
      recorded_by: String(row.recorded_by),
      created_at: String(row.created_at),
      receipt_number: receiptNumber,
      buyer_name: String(row.buyer_name),
      buyer_phone: String(row.buyer_phone),
      buyer_email: row.buyer_email ? String(row.buyer_email) : null,
      sale_price_amount: String(row.sale_price_amount),
      sale_price_currency: String(row.sale_price_currency).trim(),
      payment_mode: row.payment_mode,
      sale_date: String(row.sale_date),
      down_payment_amount: String(row.down_payment_amount),
      installment_frequency: row.installment_frequency ? String(row.installment_frequency) : null,
      installment_count: row.installment_count == null ? null : Number(row.installment_count),
      first_installment_date: row.first_installment_date ? String(row.first_installment_date) : null,
      down_payment_method: row.down_payment_method ? String(row.down_payment_method) : null,
      down_payment_reference: row.down_payment_reference ? String(row.down_payment_reference) : null,
      make: String(row.make),
      model: String(row.model),
      trim: row.trim ? String(row.trim) : null,
      model_year: Number(row.model_year),
      vehicle_identifier: row.vehicle_identifier ? String(row.vehicle_identifier) : null,
      chassis_number: row.chassis_number ? String(row.chassis_number) : null,
      previous_paid_amount: String(row.previous_paid_amount),
      collected_to_date: String(row.collected_to_date),
      outstanding_after: centsToMoneyString(saleCents - collectedCents),
      allocations,
    };

    const pdf = await generatePaymentReceiptPdf(pdfData);
    const filename = "AutoNation-Payment-Receipt-" + receiptNumber + ".pdf";
    return new Response(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": "attachment; filename=\"" + filename + "\"",
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-site",
      },
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown receipt error";
    return jsonResponse(request, {
      message: "Could not generate this payment receipt.",
      detail: process.env.NODE_ENV === "production" ? undefined : detail,
    }, 503);
  }
}
