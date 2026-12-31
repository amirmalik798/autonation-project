import { NextRequest } from "next/server";
import { getPool } from "../../../../../lib/db";
import { readAdminSession } from "../../../../../lib/admin-auth";
import { jsonResponse } from "../../../../../lib/http";
import { requireMoneyToCents } from "../../../../../lib/money";
import { readVehicleImage } from "../../../../../lib/vehicle-uploads";
import { generateSaleAgreementPdf, type SaleAgreementPdfData, type AgreementScheduleItem } from "../../../../../lib/pdf-documents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function GET(request: NextRequest, context: RouteContext) {
  if (!readAdminSession(request)) {
    return jsonResponse(request, { message: "Admin authentication required." }, 401);
  }

  const { id } = await context.params;
  if (!isUuid(id)) return jsonResponse(request, { message: "Invalid vehicle ID." }, 400);

  try {
    const result = await getPool().query(
      "SELECT COALESCE(s.company_name_snapshot, 'AutoNation Rwanda') AS company_name, COALESCE(s.company_address_snapshot, 'Not configured') AS company_address, COALESCE(s.company_contact_snapshot, 'Not configured') AS company_contact_number, COALESCE(s.company_email_snapshot, 'Not configured') AS company_email, s.company_logo_snapshot AS company_logo_url, " +
      "s.vehicle_id::text AS vehicle_id, s.buyer_name, s.buyer_phone, s.buyer_email, " +
      "s.sale_price_amount::text AS sale_price_amount, s.sale_price_words, s.sale_price_currency, " +
      "s.sale_date::text AS sale_date, s.payment_mode, s.down_payment_amount::text AS down_payment_amount, " +
      "s.installment_frequency, s.installment_count, s.first_installment_date::text AS first_installment_date, " +
      "v.make, v.model, v.trim, v.model_year, v.vehicle_identifier, v.chassis_number, v.mileage_km, " +
      "v.transmission, v.fuel_type, v.engine, v.drivetrain, v.body_type, v.exterior_color, v.interior_color, v.seats, v.doors, " +
      "(SELECT p.method FROM vehicle_sale_payments p WHERE p.vehicle_id=s.vehicle_id AND p.payment_type='down_payment' ORDER BY p.created_at, p.id LIMIT 1) AS down_payment_method, " +
      "(SELECT p.reference FROM vehicle_sale_payments p WHERE p.vehicle_id=s.vehicle_id AND p.payment_type='down_payment' ORDER BY p.created_at, p.id LIMIT 1) AS down_payment_reference, " +
      "COALESCE((SELECT json_agg(json_build_object(" +
      "'installment_number', i.installment_number, 'due_date', i.due_date::text, 'amount', i.amount::text, " +
      "'amount_paid', COALESCE(a.amount_paid, 0)::numeric(14,2)::text, " +
      "'balance', GREATEST(i.amount - COALESCE(a.amount_paid, 0), 0)::numeric(14,2)::text, " +
      "'status', CASE WHEN COALESCE(a.amount_paid, 0) >= i.amount THEN 'paid' " +
      "WHEN COALESCE(a.amount_paid, 0) > 0 THEN 'partially_paid' ELSE 'unpaid' END " +
      ") ORDER BY i.installment_number) FROM vehicle_sale_installments i " +
      "LEFT JOIN (SELECT installment_id, SUM(amount)::numeric(14,2) AS amount_paid " +
      "FROM vehicle_sale_payment_allocations GROUP BY installment_id) a ON a.installment_id=i.id " +
      "WHERE i.vehicle_id=s.vehicle_id), '[]'::json) AS schedule " +
      "FROM vehicle_sales s INNER JOIN vehicles v ON v.id=s.vehicle_id WHERE s.vehicle_id=$1 LIMIT 1",
      [id],
    );
    if (!result.rowCount) return jsonResponse(request, { message: "Sale agreement not found." }, 404);

    const row = result.rows[0] as SaleAgreementPdfData & { schedule: AgreementScheduleItem[] | string };
    const schedule = Array.isArray(row.schedule)
      ? row.schedule
      : typeof row.schedule === "string" ? JSON.parse(row.schedule) as AgreementScheduleItem[] : [];

    if (row.payment_mode === "installments") {
      const expectedCount = Number(row.installment_count || 0);
      const expectedBalance = BigInt(requireMoneyToCents(row.sale_price_amount, "Agreed sale price")) -
        BigInt(requireMoneyToCents(row.down_payment_amount, "Down payment"));
      const scheduledBalance = schedule.reduce(
        (total, item) => total + BigInt(requireMoneyToCents(item.amount, "Scheduled installment")),
        BigInt(0),
      );
      if (schedule.length !== expectedCount || scheduledBalance !== expectedBalance) {
        return jsonResponse(request, {
          message: "The saved installment schedule does not reconcile with the agreed sale price. Reconcile the plan before generating an agreement for signature.",
        }, 409);
      }
    }

    const reference = "AN-SA-" + row.sale_date.replace(/-/g, "") + "-" + row.vehicle_id.slice(0, 8).toUpperCase();
    const logoFilename = typeof (row as typeof row & { company_logo_url?: string }).company_logo_url === "string" ? String((row as typeof row & { company_logo_url?: string }).company_logo_url).split("/").pop() : "";
    const logoFile = logoFilename ? await readVehicleImage(logoFilename) : null;
    const pdf = await generateSaleAgreementPdf({ ...row, company_logo: logoFile?.buffer || null, schedule }, reference);
    const filename = "AutoNation-Sale-Agreement-" + row.vehicle_id.slice(0, 8).toUpperCase() + ".pdf";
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
    const detail = error instanceof Error ? error.message : "Unknown document error";
    return jsonResponse(request, {
      message: "Could not generate the sale agreement PDF.",
      detail: process.env.NODE_ENV === "production" ? undefined : detail,
    }, 503);
  }
}
