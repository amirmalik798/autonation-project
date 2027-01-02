import { NextRequest } from "next/server";
import type { QueryResultRow } from "pg";
import { query } from "../../../lib/db";
import { readAdminSession } from "../../../lib/admin-auth";
import { jsonResponse, optionsResponse } from "../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SaleRow = QueryResultRow & {
  vehicle_id: string;
  buyer_name: string;
  buyer_phone: string;
  buyer_email: string | null;
  sale_price_amount: string;
  sale_price_words: string | null;
  sale_price_currency: string;
  sale_date: string;
  payment_mode: "paid_in_full" | "installments";
  down_payment_amount: string;
  created_at: string;
  has_sale_agreement: boolean;
  slug: string;
  make: string;
  model: string;
  trim: string | null;
  model_year: number;
  vehicle_identifier: string | null;
  chassis_number: string | null;
  vehicle_status: string;
  image_url: string;
  listing_price_amount: string | null;
  listing_price_currency: string;
};

type RevenueRow = QueryResultRow & {
  currency: string;
  amount: string;
};

type StatsRow = QueryResultRow & {
  total: string;
  this_month: string;
  today: string;
  agreements_on_file: string;
};

function isValidDateOnly(value: string) {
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

export async function GET(request: NextRequest) {
  if (!readAdminSession(request)) {
    return jsonResponse(request, { message: "Admin authentication required." }, 401);
  }

  try {
    const search = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 100);
    const rawFromDate = (request.nextUrl.searchParams.get("from") || "").trim();
    const rawToDate = (request.nextUrl.searchParams.get("to") || "").trim();
    if ((rawFromDate && !isValidDateOnly(rawFromDate)) || (rawToDate && !isValidDateOnly(rawToDate))) {
      return jsonResponse(request, { message: "Use valid dates in YYYY-MM-DD format." }, 400);
    }
    if (rawFromDate && rawToDate && rawFromDate > rawToDate) {
      return jsonResponse(request, { message: "The start date must be on or before the end date." }, 400);
    }

    const requestedPage = Number(request.nextUrl.searchParams.get("page") || 1);
    const page = Number.isInteger(requestedPage) ? Math.max(1, Math.min(10000, requestedPage)) : 1;
    const pageSize = 25;
    const requestedSort = (request.nextUrl.searchParams.get("sort") || "newest_sale").trim();
    const sortOptions: Record<string, string> = {
      newest_sale: "s.sale_date DESC, s.created_at DESC, s.vehicle_id DESC",
      oldest_sale: "s.sale_date ASC, s.created_at ASC, s.vehicle_id ASC",
      recently_recorded: "s.created_at DESC, s.sale_date DESC, s.vehicle_id DESC",
      buyer_asc: "s.buyer_name ASC, s.sale_date DESC, s.vehicle_id DESC",
      vehicle_asc: "v.make ASC, v.model ASC, s.sale_date DESC, s.vehicle_id DESC",
    };
    const orderBy = sortOptions[requestedSort] || sortOptions.newest_sale;
    const values: unknown[] = [];
    const where: string[] = [];
    const dateValues: unknown[] = [];
    const dateWhere: string[] = [];

    if (rawFromDate) {
      dateValues.push(rawFromDate);
      dateWhere.push("s.sale_date >= $" + dateValues.length + "::date");
    }
    if (rawToDate) {
      dateValues.push(rawToDate);
      dateWhere.push("s.sale_date <= $" + dateValues.length + "::date");
    }
    values.push(...dateValues);
    where.push(...dateWhere);

    if (search) {
      values.push("%" + search + "%");
      const term = "$" + values.length;
      where.push(
        "(s.buyer_name ILIKE " + term +
        " OR s.buyer_phone ILIKE " + term +
        " OR COALESCE(s.buyer_email, '') ILIKE " + term +
        " OR v.make ILIKE " + term +
        " OR v.model ILIKE " + term +
        " OR v.slug ILIKE " + term +
        " OR COALESCE(v.vehicle_identifier, '') ILIKE " + term +
        " OR COALESCE(v.chassis_number, '') ILIKE " + term + ")"
      );
    }

    const from = "FROM vehicle_sales s INNER JOIN vehicles v ON v.id = s.vehicle_id ";
    const filter = where.length ? "WHERE " + where.join(" AND ") + " " : "";
    const dateFilter = dateWhere.length ? "WHERE " + dateWhere.join(" AND ") + " " : "";
    const statsDateWhere = dateWhere.map((condition) =>
      condition.replace(/\$(\d+)/g, (_match, index: string) => "$" + (Number(index) + 1))
    );
    const statsFilter = statsDateWhere.length ? "WHERE " + statsDateWhere.join(" AND ") + " " : "";
    const statsValues = [kigaliDate(), ...dateValues];

    const [countResult, statsResult, revenueResult] = await Promise.all([
      query<{ count: string }>(
        "SELECT COUNT(*)::text AS count " + from + filter,
        values,
      ),
      query<StatsRow>(
        "SELECT COUNT(*)::text AS total, " +
        "COUNT(*) FILTER (WHERE sale_date >= date_trunc('month', $1::date)::date)::text AS this_month, " +
        "COUNT(*) FILTER (WHERE sale_date = $1::date)::text AS today, " +
        "COUNT(*) FILTER (WHERE s.agreement_file_name IS NOT NULL)::text AS agreements_on_file " +
        "FROM vehicle_sales s " + statsFilter,
        statsValues,
      ),
      query<RevenueRow>(
        "SELECT s.sale_price_currency AS currency, SUM(s.sale_price_amount)::text AS amount " +
        "FROM vehicle_sales s " + dateFilter +
        "GROUP BY s.sale_price_currency ORDER BY s.sale_price_currency",
        dateValues,
      ),
    ]);

    const count = Number(countResult.rows[0]?.count || 0);
    const pages = Math.max(1, Math.ceil(count / pageSize));
    const currentPage = Math.min(page, pages);
    const offset = (currentPage - 1) * pageSize;
    const listValues = [...values, pageSize, offset];
    const limitParameter = values.length + 1;
    const offsetParameter = values.length + 2;
    const salesResult = await query<SaleRow>(
      "SELECT s.vehicle_id::text AS vehicle_id, s.buyer_name, s.buyer_phone, s.buyer_email, " +
      "s.sale_price_amount::text AS sale_price_amount, s.sale_price_words, s.sale_price_currency, s.sale_date::text AS sale_date, " +
      "s.payment_mode, s.down_payment_amount::text AS down_payment_amount, " +
      "s.created_at::text AS created_at, (s.agreement_file_name IS NOT NULL) AS has_sale_agreement, " +
      "v.slug, v.make, v.model, v.trim, v.model_year, v.vehicle_identifier, v.chassis_number, v.status AS vehicle_status, " +
      "v.image_url, v.price_amount::text AS listing_price_amount, v.price_currency AS listing_price_currency " +
      from + filter +
      "ORDER BY " + orderBy + " " +
      "LIMIT $" + limitParameter + " OFFSET $" + offsetParameter,
      listValues,
    );

    const stats = statsResult.rows[0] || {
      total: "0",
      this_month: "0",
      today: "0",
      agreements_on_file: "0",
    };

    return jsonResponse(request, {
      sales: salesResult.rows,
      count,
      page: currentPage,
      pages,
      pageSize,
      stats: {
        total: Number(stats.total),
        this_month: Number(stats.this_month),
        today: Number(stats.today),
        agreements_on_file: Number(stats.agreements_on_file),
      },
      revenueByCurrency: revenueResult.rows.map((row) => ({
        currency: row.currency,
        amount: row.amount,
      })),
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown database error";
    return jsonResponse(request, {
      message: "Could not load sales records. Check that the vehicle sales migration has been applied.",
      detail: process.env.NODE_ENV === "production" ? undefined : detail,
    }, 503);
  }
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}
