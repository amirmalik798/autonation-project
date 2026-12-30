import { NextRequest } from "next/server";
import type { QueryResultRow } from "pg";
import { query } from "../../lib/db";
import { jsonResponse, optionsResponse } from "../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type VehicleRow = QueryResultRow & {
  id: string;
  slug: string;
  make: string;
  model: string;
  trim: string | null;
  model_year: number;
  price_amount: string | null;
  price_currency: string;
  transmission: string | null;
  fuel_type: string | null;
  mileage_km: number | null;
  body_type: string | null;
  image_url: string;
  is_demo: boolean;
};

export async function GET(request: NextRequest) {
  try {
    const featuredOnly = request.nextUrl.searchParams.get("featured") !== "false";
    const values: unknown[] = [];
    let where = "WHERE status = 'available'";

    if (featuredOnly) {
      where += " AND is_featured = $1";
      values.push(true);
    }

    const result = await query<VehicleRow>(
      `SELECT id, slug, make, model, trim, model_year, price_amount::text, price_currency,
              transmission, fuel_type, mileage_km, body_type, image_url, is_demo
       FROM vehicles ${where} ORDER BY created_at DESC LIMIT 12`,
      values,
    );

    return jsonResponse(request, { vehicles: result.rows, count: result.rowCount ?? 0 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown database error";
    return jsonResponse(request, {
      message: "Vehicle inventory is temporarily unavailable.",
      detail: process.env.NODE_ENV === "production" ? undefined : message,
    }, 503);
  }
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}
