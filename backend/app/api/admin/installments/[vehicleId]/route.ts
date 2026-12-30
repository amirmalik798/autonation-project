import { NextRequest } from "next/server";
import type { PoolClient, QueryResultRow } from "pg";
import { getPool, query } from "../../../../lib/db";
import { isTrustedAdminOrigin, readAdminSession } from "../../../../lib/admin-auth";
import { jsonResponse, optionsResponse } from "../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ vehicleId: string }> };

const paymentMethods = ["cash", "bank_transfer", "mobile_money", "card", "cheque", "other"];

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function kigaliDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Kigali",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return values.year + "-" + values.month + "-" + values.day;
}

function cents(value: number) {
  return Math.round((value + Number.EPSILON) * 100);
}

async function readPlan(vehicleId: string) {
  const asOfDate = kigaliDate();
  const planResult = await query<QueryResultRow>(
    "SELECT s.vehicle_id::text AS vehicle_id, s.buyer_name, s.buyer_phone, s.buyer_email, " +
    "s.sale_price_amount::text AS sale_price_amount, s.sale_price_currency, s.sale_date::text AS sale_date, " +
    "s.down_payment_amount::text AS down_payment_amount, s.installment_frequency, s.installment_count, " +
    "s.first_installment_date::text AS first_installment_date, v.make, v.model, v.trim, v.model_year, " +
    "v.vehicle_identifier, v.slug, v.image_url " +
    "FROM vehicle_sales s INNER JOIN vehicles v ON v.id=s.vehicle_id " +
    "WHERE s.vehicle_id=$1 AND s.payment_mode='installments'",
    [vehicleId],
  );
  if (!planResult.rows[0]) return null;

  const installmentsResult = await query<QueryResultRow>(
    "SELECT i.id::text AS id, i.installment_number, i.due_date::text AS due_date, " +
    "i.amount::text AS amount, COALESCE(SUM(a.amount),0)::numeric(14,2)::text AS amount_paid, " +
    "(i.amount - COALESCE(SUM(a.amount),0))::numeric(14,2)::text AS balance, " +
    "CASE WHEN i.amount - COALESCE(SUM(a.amount),0) <= 0 THEN 'paid' " +
    "WHEN i.due_date < $2::date THEN 'overdue' WHEN i.due_date = $2::date THEN 'due' ELSE 'upcoming' END AS status " +
    "FROM vehicle_sale_installments i " +
    "LEFT JOIN vehicle_sale_payment_allocations a ON a.installment_id=i.id " +
    "WHERE i.vehicle_id=$1 GROUP BY i.id ORDER BY i.installment_number",
    [vehicleId, asOfDate],
  );

  const paymentsResult = await query<QueryResultRow>(
    "SELECT p.id::text AS id, p.payment_type, p.amount::text AS amount, p.currency, " +
    "p.paid_on::text AS paid_on, p.method, p.reference, p.notes, p.recorded_by, p.created_at::text AS created_at, " +
    "COALESCE(json_agg(json_build_object('installment_number', i.installment_number, 'amount', a.amount::text) " +
    "ORDER BY i.installment_number) FILTER (WHERE i.id IS NOT NULL), '[]'::json) AS allocations " +
    "FROM vehicle_sale_payments p " +
    "LEFT JOIN vehicle_sale_payment_allocations a ON a.payment_id=p.id " +
    "LEFT JOIN vehicle_sale_installments i ON i.id=a.installment_id " +
    "WHERE p.vehicle_id=$1 GROUP BY p.id ORDER BY p.paid_on DESC, p.created_at DESC",
    [vehicleId],
  );

  const sale = planResult.rows[0];
  const totalPaid = paymentsResult.rows.reduce((sum, payment) => sum + Number(payment.amount), 0);
  const outstanding = Math.max(0, Number(sale.sale_price_amount) - totalPaid);
  const overdueAmount = installmentsResult.rows
    .filter((row) => row.status === "overdue")
    .reduce((sum, row) => sum + Number(row.balance), 0);
  const dueAmount = installmentsResult.rows
    .filter((row) => row.status === "due")
    .reduce((sum, row) => sum + Number(row.balance), 0);
  const upcomingAmount = installmentsResult.rows
    .filter((row) => row.status === "upcoming")
    .reduce((sum, row) => sum + Number(row.balance), 0);
  const nextDue = installmentsResult.rows.find((row) => Number(row.balance) > 0);

  return {
    plan: sale,
    installments: installmentsResult.rows,
    payments: paymentsResult.rows,
    asOfDate,
    summary: {
      totalPaid: totalPaid.toFixed(2),
      outstanding: outstanding.toFixed(2),
      overdueAmount: overdueAmount.toFixed(2),
      dueAmount: dueAmount.toFixed(2),
      upcomingAmount: upcomingAmount.toFixed(2),
      nextDueDate: nextDue?.due_date || null,
      nextDueAmount: nextDue?.balance || "0.00",
      paidInstallments: installmentsResult.rows.filter((row) => row.status === "paid").length,
      totalInstallments: installmentsResult.rows.length,
    },
  };
}

export async function GET(request: NextRequest, context: RouteContext) {
  if (!readAdminSession(request)) {
    return jsonResponse(request, { message: "Admin authentication required." }, 401);
  }
  const { vehicleId } = await context.params;
  if (!isUuid(vehicleId)) return jsonResponse(request, { message: "Invalid vehicle ID." }, 400);

  try {
    const data = await readPlan(vehicleId);
    if (!data) return jsonResponse(request, { message: "Installment plan not found." }, 404);
    return jsonResponse(request, data);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown database error";
    return jsonResponse(request, {
      message: "Could not load this installment plan.",
      detail: process.env.NODE_ENV === "production" ? undefined : detail,
    }, 503);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  if (!isTrustedAdminOrigin(request)) {
    return jsonResponse(request, { message: "Request origin is not allowed." }, 403);
  }
  const session = readAdminSession(request);
  if (!session) return jsonResponse(request, { message: "Admin authentication required." }, 401);
  const { vehicleId } = await context.params;
  if (!isUuid(vehicleId)) return jsonResponse(request, { message: "Invalid vehicle ID." }, 400);

  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return jsonResponse(request, { message: "Enter the payment details." }, 400);
  }

  const amountRaw = typeof body.amount === "string" || typeof body.amount === "number" ? String(body.amount).trim() : "";
  const amount = amountRaw ? Number(amountRaw) : Number.NaN;
  const paidOn = typeof body.paidOn === "string" ? body.paidOn.trim() : "";
  const method = typeof body.method === "string" ? body.method : "";
  const reference = typeof body.reference === "string" ? body.reference.trim().slice(0, 120) : "";
  const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 1000) : "";

  if (!Number.isFinite(amount) || amount <= 0 || cents(amount) !== amount * 100) {
    return jsonResponse(request, { message: "Enter a payment amount greater than zero with up to two decimal places." }, 400);
  }
  if (!isDateOnly(paidOn)) return jsonResponse(request, { message: "Choose a valid payment date." }, 400);
  if (paidOn > kigaliDate()) return jsonResponse(request, { message: "Payment date cannot be in the future." }, 400);
  if (!paymentMethods.includes(method)) return jsonResponse(request, { message: "Choose a valid payment method." }, 400);

  const client: PoolClient = await getPool().connect();
  try {
    await client.query("BEGIN");
    const saleResult = await client.query<{
      payment_mode: string;
      sale_price_amount: string;
      sale_price_currency: string;
    }>(
      "SELECT payment_mode, sale_price_amount::text AS sale_price_amount, sale_price_currency " +
      "FROM vehicle_sales WHERE vehicle_id=$1 FOR UPDATE",
      [vehicleId],
    );
    const sale = saleResult.rows[0];
    if (!sale || sale.payment_mode !== "installments") {
      await client.query("ROLLBACK");
      return jsonResponse(request, { message: "This vehicle does not have an active installment plan." }, 404);
    }

    const paidResult = await client.query<{ total: string }>(
      "SELECT COALESCE(SUM(amount),0)::text AS total FROM vehicle_sale_payments WHERE vehicle_id=$1",
      [vehicleId],
    );
    const outstandingCents = cents(Number(sale.sale_price_amount)) - cents(Number(paidResult.rows[0]?.total || 0));
    if (cents(amount) > outstandingCents) {
      await client.query("ROLLBACK");
      return jsonResponse(request, {
        message: "This payment exceeds the remaining balance of " + sale.sale_price_currency + " " + (Math.max(0, outstandingCents) / 100).toFixed(2) + ".",
      }, 400);
    }

    // Lock all schedule rows while allocating this payment. The sale-row lock serializes payment posts for this vehicle.
    await client.query(
      "SELECT id FROM vehicle_sale_installments WHERE vehicle_id=$1 ORDER BY due_date, installment_number FOR UPDATE",
      [vehicleId],
    );

    const inserted = await client.query<{ id: string }>(
      "INSERT INTO vehicle_sale_payments (vehicle_id, payment_type, amount, currency, paid_on, method, reference, notes, recorded_by) " +
      "VALUES ($1,'installment',$2,$3,$4,$5,$6,$7,$8) RETURNING id",
      [vehicleId, amount.toFixed(2), sale.sale_price_currency, paidOn, method, reference || null, notes || null, session.email],
    );
    let remaining = cents(amount);
    const schedules = await client.query<{
      id: string;
      amount: string;
      paid: string;
    }>(
      "SELECT i.id::text AS id, i.amount::text AS amount, COALESCE(SUM(a.amount),0)::text AS paid " +
      "FROM vehicle_sale_installments i LEFT JOIN vehicle_sale_payment_allocations a ON a.installment_id=i.id " +
      "WHERE i.vehicle_id=$1 GROUP BY i.id ORDER BY i.due_date, i.installment_number",
      [vehicleId],
    );

    for (const installment of schedules.rows) {
      if (remaining <= 0) break;
      const balance = cents(Number(installment.amount)) - cents(Number(installment.paid));
      if (balance <= 0) continue;
      const allocation = Math.min(remaining, balance);
      await client.query(
        "INSERT INTO vehicle_sale_payment_allocations (payment_id, installment_id, vehicle_id, amount) VALUES ($1,$2,$3,$4)",
        [inserted.rows[0].id, installment.id, vehicleId, (allocation / 100).toFixed(2)],
      );
      remaining -= allocation;
    }

    if (remaining !== 0) throw new Error("Payment could not be fully allocated against the installment schedule.");
    await client.query("COMMIT");
    const data = await readPlan(vehicleId);
    if (!data) return jsonResponse(request, { message: "Payment was recorded, but the plan could not be reloaded. Refresh to view the updated balance." }, 200);
    return jsonResponse(request, { message: "Payment recorded and allocated to the oldest outstanding installments.", ...data });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    const detail = error instanceof Error ? error.message : "Unknown payment error";
    return jsonResponse(request, {
      message: "Could not record this installment payment.",
      detail: process.env.NODE_ENV === "production" ? undefined : detail,
    }, detail.includes("allocated") ? 400 : 503);
  } finally {
    client.release();
  }
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}
