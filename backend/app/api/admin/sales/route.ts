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
  sale_price_currency: string;
  sale_date: string;
  created_at: string;
  has_sale_agreement: boolean;
  slug: string;
  make: string;
  model: string;
  trim: string | null;
  model_year: number;
  vehicle_identifier: string | null;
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

export async function GET(request: NextRequest) {
  if (!readAdminSession(request)) {
    return jsonResponse(request, { message: "Admin authentication required." }, 401);
  }

  try {
    const search = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 100);
    const requestedPage = Number(request.nextUrl.searchParams.get("page") || 1);
    const page = Number.isInteger(requestedPage) ? Math.max(1, requestedPage) : 1;
    const pageSize = 25;
    const values: unknown[] = [];
    const where: string[] = [];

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
        " OR COALESCE(v.vehicle_identifier, '') ILIKE " + term + ")"
      );
    }

    const from = "FROM vehicle_sales s INNER JOIN vehicles v ON v.id = s.vehicle_id ";
    const filter = where.length ? "WHERE " + where.join(" AND ") + " " : "";

    const [countResult, statsResult, revenueResult] = await Promise.all([
      query<{ count: string }>(
        "SELECT COUNT(*)::text AS count " + from + filter,
        values,
      ),
      query<StatsRow>(
        "SELECT COUNT(*)::text AS total, " +
        "COUNT(*) FILTER (WHERE sale_date >= date_trunc('month', CURRENT_DATE)::date)::text AS this_month, " +
        "COUNT(*) FILTER (WHERE sale_date = CURRENT_DATE)::text AS today, " +
        "COUNT(*) FILTER (WHERE agreement_file_name IS NOT NULL)::text AS agreements_on_file " +
        "FROM vehicle_sales",
      ),
      query<RevenueRow>(
        "SELECT sale_price_currency AS currency, SUM(sale_price_amount)::text AS amount " +
        "FROM vehicle_sales GROUP BY sale_price_currency ORDER BY sale_price_currency",
      ),
    ]);

    const offset = (page - 1) * pageSize;
    const listValues = [...values, pageSize, offset];
    const limitParameter = values.length + 1;
    const offsetParameter = values.length + 2;
    const salesResult = await query<SaleRow>(
      "SELECT s.vehicle_id::text AS vehicle_id, s.buyer_name, s.buyer_phone, s.buyer_email, " +
      "s.sale_price_amount::text AS sale_price_amount, s.sale_price_currency, s.sale_date::text AS sale_date, " +
      "s.created_at::text AS created_at, (s.agreement_file_name IS NOT NULL) AS has_sale_agreement, " +
      "v.slug, v.make, v.model, v.trim, v.model_year, v.vehicle_identifier, v.status AS vehicle_status, " +
      "v.image_url, v.price_amount::text AS listing_price_amount, v.price_currency AS listing_price_currency " +
      from + filter +
      "ORDER BY s.sale_date DESC, s.created_at DESC " +
      "LIMIT $" + limitParameter + " OFFSET $" + offsetParameter,
      listValues,
    );

    const count = Number(countResult.rows[0]?.count || 0);
    const stats = statsResult.rows[0] || {
      total: "0",
      this_month: "0",
      today: "0",
      agreements_on_file: "0",
    };

    return jsonResponse(request, {
      sales: salesResult.rows,
      count,
      page,
      pages: Math.max(1, Math.ceil(count / pageSize)),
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
