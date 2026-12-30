import { NextRequest } from "next/server";
import type { QueryResultRow } from "pg";
import { query } from "../../../lib/db";
import { jsonResponse, optionsResponse } from "../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type VehicleDetailRow = QueryResultRow & {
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

type RouteContext = {
  params: Promise<{ slug: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;

  if (!slug || slug.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(slug)) {
    return jsonResponse(request, { message: "A valid vehicle slug is required." }, 400);
  }

  try {
    const result = await query<VehicleDetailRow>(
      "SELECT id, slug, make, model, trim, model_year, price_amount::text, price_currency, " +
        "transmission, fuel_type, mileage_km, body_type, image_url, is_demo " +
        "FROM vehicles WHERE slug = $1 AND status = 'available' LIMIT 1",
      [slug],
    );

    if (!result.rows[0]) {
      return jsonResponse(request, { message: "This vehicle could not be found or is no longer available." }, 404);
    }

    return jsonResponse(request, { vehicle: result.rows[0] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown database error";
    return jsonResponse(request, {
      message: "Vehicle details are temporarily unavailable.",
      detail: process.env.NODE_ENV === "production" ? undefined : message,
    }, 503);
  }
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}
