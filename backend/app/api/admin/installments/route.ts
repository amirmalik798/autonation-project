import { NextRequest } from "next/server";
import type { QueryResultRow } from "pg";
import { query } from "../../../lib/db";
import { readAdminSession } from "../../../lib/admin-auth";
import { jsonResponse, optionsResponse } from "../../../lib/http";
import { centsToMoneyString, requireMoneyToCents } from "../../../lib/money";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

const installmentCte = `
  WITH allocation_totals AS (
    SELECT installment_id, SUM(amount)::numeric(14,2) AS amount_paid
    FROM vehicle_sale_payment_allocations
    GROUP BY installment_id
  ),
  calculated_installments AS (
    SELECT i.id, i.vehicle_id, i.installment_number, i.due_date,
      i.amount::numeric(14,2) AS installment_amount,
      COALESCE(a.amount_paid, 0)::numeric(14,2) AS amount_paid,
      (i.amount - COALESCE(a.amount_paid, 0))::numeric(14,2) AS balance,
      s.sale_price_currency AS currency,
      s.buyer_name, s.buyer_phone, s.buyer_email,
      v.make, v.model, v.trim, v.model_year, v.vehicle_identifier, v.chassis_number, v.slug, v.image_url
    FROM vehicle_sale_installments i
    INNER JOIN vehicle_sales s ON s.vehicle_id = i.vehicle_id
    INNER JOIN vehicles v ON v.id = i.vehicle_id
    LEFT JOIN allocation_totals a ON a.installment_id = i.id
  ),
  installment_rows AS (
    SELECT calculated_installments.*,
      CASE
        WHEN balance <= 0 THEN 'paid'
        WHEN due_date < $1::date THEN 'overdue'
        WHEN due_date = $1::date THEN 'due'
        ELSE 'upcoming'
      END AS status
    FROM calculated_installments
  )
`;

type SummaryRow = QueryResultRow & {
  status: string;
  record_count: string;
  plan_count: string;
  balance: string;
  currency: string;
};

export async function GET(request: NextRequest) {
  if (!readAdminSession(request)) {
    return jsonResponse(request, { message: "Admin authentication required." }, 401);
  }

  try {
    const params = request.nextUrl.searchParams;
    const search = (params.get("q") || "").trim().slice(0, 100);
    const status = (params.get("status") || "all").trim();
    const allowedStatuses = ["all", "overdue", "due", "due_this_month", "upcoming", "paid"];
    const filterStatus = allowedStatuses.includes(status) ? status : "all";
    const requestedPage = Number(params.get("page") || 1);
    const page = Number.isInteger(requestedPage) ? Math.max(1, Math.min(10000, requestedPage)) : 1;
    const pageSize = 25;
    const requestedSort = (params.get("sort") || "priority").trim();
    const sortOptions: Record<string, string> = {
      priority: "CASE status WHEN 'overdue' THEN 0 WHEN 'due' THEN 1 WHEN 'upcoming' THEN 2 ELSE 3 END, due_date ASC, buyer_name ASC, installment_number ASC, id ASC",
      due_soon: "due_date ASC, CASE status WHEN 'overdue' THEN 0 WHEN 'due' THEN 1 WHEN 'upcoming' THEN 2 ELSE 3 END, buyer_name ASC, installment_number ASC, id ASC",
      due_latest: "due_date DESC, CASE status WHEN 'overdue' THEN 0 WHEN 'due' THEN 1 WHEN 'upcoming' THEN 2 ELSE 3 END, buyer_name ASC, installment_number ASC, id ASC",
      buyer_asc: "buyer_name ASC, due_date ASC, installment_number ASC, id ASC",
      balance_desc: "balance DESC, CASE status WHEN 'overdue' THEN 0 WHEN 'due' THEN 1 WHEN 'upcoming' THEN 2 ELSE 3 END, due_date ASC, buyer_name ASC, installment_number ASC, id ASC",
    };
    const activeSort = sortOptions[requestedSort] ? requestedSort : "priority";
    const orderBy = sortOptions[activeSort];
    const asOfDate = kigaliDate();

    const values: unknown[] = [asOfDate];
    const where: string[] = [];
    if (filterStatus === "due_this_month") {
      where.push(
        "due_date >= date_trunc('month', $1::date)::date AND " +
        "due_date < (date_trunc('month', $1::date) + interval '1 month')::date AND balance > 0"
      );
    } else if (filterStatus !== "all") {
      values.push(filterStatus);
      where.push("status = $" + values.length);
    }
    if (search) {
      values.push("%" + search + "%");
      const term = "$" + values.length;
      where.push(
        "(buyer_name ILIKE " + term + " OR buyer_phone ILIKE " + term +
        " OR COALESCE(buyer_email, '') ILIKE " + term +
        " OR make ILIKE " + term + " OR model ILIKE " + term +
        " OR COALESCE(vehicle_identifier, '') ILIKE " + term + " OR COALESCE(chassis_number, '') ILIKE " + term + " OR slug ILIKE " + term + ")"
      );
    }
    const filter = where.length ? "WHERE " + where.join(" AND ") : "";

    const [countResult, summaryResult, dueThisMonthResult] = await Promise.all([
      query<{ count: string }>(
        installmentCte + " SELECT COUNT(*)::text AS count FROM installment_rows " + filter,
        values,
      ),
      query<SummaryRow>(
        installmentCte +
        " SELECT status, COUNT(*)::text AS record_count, COUNT(DISTINCT vehicle_id)::text AS plan_count, " +
        "SUM(balance) FILTER (WHERE balance > 0)::text AS balance, currency " +
        "FROM installment_rows GROUP BY status, currency ORDER BY status, currency",
        [asOfDate],
      ),
      query<QueryResultRow & { currency: string; record_count: string; balance: string }>(
        installmentCte +
        " SELECT currency, COUNT(*)::text AS record_count, SUM(balance)::text AS balance " +
        "FROM installment_rows WHERE due_date >= date_trunc('month', $1::date)::date " +
        "AND due_date < (date_trunc('month', $1::date) + interval '1 month')::date " +
        "AND balance > 0 GROUP BY currency ORDER BY currency",
        [asOfDate],
      ),
    ]);

    const count = Number(countResult.rows[0]?.count || 0);
    const pages = Math.max(1, Math.ceil(count / pageSize));
    const currentPage = Math.min(page, pages);
    const listValues = [...values, pageSize, (currentPage - 1) * pageSize];
    const listResult = await query<QueryResultRow>(
      installmentCte +
      " SELECT id::text AS id, vehicle_id::text AS vehicle_id, installment_number, due_date::text AS due_date, " +
      "installment_amount::text AS installment_amount, amount_paid::text AS amount_paid, balance::text AS balance, " +
      "currency, buyer_name, buyer_phone, buyer_email, make, model, trim, model_year, vehicle_identifier, chassis_number, slug, image_url, status " +
      "FROM installment_rows " + filter +
      " ORDER BY " + orderBy + " " +
      "LIMIT $" + (values.length + 1) + " OFFSET $" + (values.length + 2),
      listValues,
    );

    const statusCounts = { overdue: 0, due: 0, upcoming: 0, paid: 0 };
    const balancesByCurrency = new Map<string, number>();
    const overdueByCurrency = new Map<string, number>();
    const dueByCurrency = new Map<string, number>();
    const upcomingByCurrency = new Map<string, number>();
    for (const row of summaryResult.rows) {
      const key = row.status as keyof typeof statusCounts;
      if (key in statusCounts) statusCounts[key] += Number(row.record_count || 0);
      const balanceCents = requireMoneyToCents(row.balance || "0", "Installment balance");
      if (balanceCents <= 0) continue;
      balancesByCurrency.set(row.currency, (balancesByCurrency.get(row.currency) || 0) + balanceCents);
      const destination = row.status === "overdue" ? overdueByCurrency
        : row.status === "due" ? dueByCurrency
        : row.status === "upcoming" ? upcomingByCurrency
        : null;
      if (destination) destination.set(row.currency, (destination.get(row.currency) || 0) + balanceCents);
    }
    const dueThisMonthByCurrency = new Map<string, number>();
    let dueThisMonth = 0;
    for (const row of dueThisMonthResult.rows) {
      dueThisMonth += Number(row.record_count || 0);
      dueThisMonthByCurrency.set(row.currency, requireMoneyToCents(row.balance || "0", "This month's installment balance"));
    }
    const serializeBalances = (source: Map<string, number>) =>
      Array.from(source, ([currency, amountCents]) => ({ currency, amount: centsToMoneyString(amountCents) }));

    return jsonResponse(request, {
      installments: listResult.rows,
      count,
      page: currentPage,
      pages,
      pageSize,
      sort: activeSort,
      asOfDate,
      summary: {
        ...statusCounts,
        dueThisMonth,
        dueThisMonthByCurrency: serializeBalances(dueThisMonthByCurrency),
        outstandingByCurrency: serializeBalances(balancesByCurrency),
        overdueByCurrency: serializeBalances(overdueByCurrency),
        dueByCurrency: serializeBalances(dueByCurrency),
        upcomingByCurrency: serializeBalances(upcomingByCurrency),
      },
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown database error";
    return jsonResponse(request, {
      message: "Could not load installment tracking. Confirm migration 006_vehicle_installment_payments.sql has been applied.",
      detail: process.env.NODE_ENV === "production" ? undefined : detail,
    }, 503);
  }
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}
