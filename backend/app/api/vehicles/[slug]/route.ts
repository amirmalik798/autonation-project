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
  description: string | null;
  condition: string;
  engine: string | null;
  drivetrain: string | null;
  exterior_color: string | null;
  interior_color: string | null;
  seats: number | null;
  doors: number | null;
  features: string[];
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
        "transmission, fuel_type, mileage_km, body_type, image_url, is_demo, description, condition, " +
        "engine, drivetrain, exterior_color, interior_color, seats, doors, features " +
        "FROM vehicles WHERE slug = $1 AND status = 'available' LIMIT 1",
      [slug],
    );

    if (!result.rows[0]) {
      return jsonResponse(request, { message: "This vehicle could not be found or is no longer available." }, 404);
    }

    const images = await query(
      "SELECT id, image_url, alt_text, sort_order, is_primary FROM vehicle_images " +
        "WHERE vehicle_id = $1 ORDER BY is_primary DESC, sort_order ASC, created_at ASC",
      [result.rows[0].id],
    );

    return jsonResponse(request, {
      vehicle: {
        ...result.rows[0],
        images: images.rows.length ? images.rows : [{
          id: "cover",
          image_url: result.rows[0].image_url,
          alt_text: result.rows[0].make + " " + result.rows[0].model,
          sort_order: 0,
          is_primary: true,
        }],
      },
    });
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
