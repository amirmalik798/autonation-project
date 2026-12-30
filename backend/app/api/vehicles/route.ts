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

function readInteger(value: string | null, minimum: number, maximum: number): number | null {
  if (!value) return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum || parsed > maximum) return null;
  return parsed;
}

function readText(value: string | null, maximumLength = 80): string {
  return (value || "").trim().slice(0, maximumLength);
}

const sortOptions: Record<string, string> = {
  recently_updated: "updated_at DESC, created_at DESC, id DESC",
  recently_added: "created_at DESC, id DESC",
  oldest_added: "created_at ASC, id ASC",
  // Keep the previous query value working for existing links or clients.
  newest: "created_at DESC, id DESC",
  year_desc: "model_year DESC, updated_at DESC, id DESC",
  year_asc: "model_year ASC, updated_at DESC, id DESC",
  mileage_asc: "mileage_km ASC NULLS LAST, updated_at DESC, id DESC",
  price_asc: "price_amount ASC NULLS LAST, updated_at DESC, id DESC",
  price_desc: "price_amount DESC NULLS LAST, updated_at DESC, id DESC",
  make_asc: "make ASC, model ASC, updated_at DESC, id DESC",
};

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const values: unknown[] = [];
    const conditions = ["status = 'available'"];

    const addFilter = (column: string, value: unknown) => {
      values.push(value);
      conditions.push(column + " $" + values.length);
    };

    // Preserve the original contract: featured is the default; featured=false returns all available vehicles.
    if (params.get("featured") !== "false") {
      addFilter("is_featured =", true);
    }

    const search = readText(params.get("q"));
    if (search) {
      addFilter("CONCAT_WS(' ', make, model, trim) ILIKE", "%" + search + "%");
    }

    const make = readText(params.get("make"));
    if (make) addFilter("make ILIKE", "%" + make + "%");

    const bodyType = readText(params.get("bodyType"));
    if (bodyType) addFilter("body_type ILIKE", bodyType);

    const transmission = readText(params.get("transmission"));
    if (transmission) addFilter("transmission ILIKE", transmission);

    const fuelType = readText(params.get("fuelType"));
    if (fuelType) addFilter("fuel_type ILIKE", fuelType);

    const yearFrom = readInteger(params.get("yearFrom"), 1950, 2100);
    if (yearFrom !== null) addFilter("model_year >=", yearFrom);

    const yearTo = readInteger(params.get("yearTo"), 1950, 2100);
    if (yearTo !== null) addFilter("model_year <=", yearTo);

    const minimumMileage = readInteger(params.get("minMileage"), 0, 2_000_000);
    if (minimumMileage !== null) addFilter("mileage_km >=", minimumMileage);

    const maximumMileage = readInteger(params.get("maxMileage"), 0, 2_000_000);
    if (maximumMileage !== null) addFilter("mileage_km <=", maximumMileage);

    const requestedSort = readText(params.get("sort"), 24);
    const orderBy = sortOptions[requestedSort] || sortOptions.recently_updated;
    const page = readInteger(params.get("page"), 1, 10_000) || 1;
    const pageSize = readInteger(params.get("limit"), 1, 48) || 12;
    const offset = (page - 1) * pageSize;

    const includeFacets = params.get("includeFacets") === "true";
    const [countResult, facetsResult] = await Promise.all([
      query<{ count: string }>(
        "SELECT COUNT(*)::text AS count FROM vehicles WHERE " + conditions.join(" AND "),
        values,
      ),
      includeFacets
        ? query<{
            makes: string[];
            body_types: string[];
            transmissions: string[];
            fuel_types: string[];
            years: number[];
          }>(
            "SELECT " +
            "ARRAY(SELECT DISTINCT BTRIM(make) FROM vehicles WHERE status='available' AND NULLIF(BTRIM(make), '') IS NOT NULL ORDER BY 1) AS makes, " +
            "ARRAY(SELECT DISTINCT BTRIM(body_type) FROM vehicles WHERE status='available' AND NULLIF(BTRIM(body_type), '') IS NOT NULL ORDER BY 1) AS body_types, " +
            "ARRAY(SELECT DISTINCT BTRIM(transmission) FROM vehicles WHERE status='available' AND NULLIF(BTRIM(transmission), '') IS NOT NULL ORDER BY 1) AS transmissions, " +
            "ARRAY(SELECT DISTINCT BTRIM(fuel_type) FROM vehicles WHERE status='available' AND NULLIF(BTRIM(fuel_type), '') IS NOT NULL ORDER BY 1) AS fuel_types, " +
            "ARRAY(SELECT DISTINCT model_year FROM vehicles WHERE status='available' ORDER BY 1 DESC) AS years",
          )
        : Promise.resolve(null),
    ]);
    const count = Number(countResult.rows[0]?.count || 0);
    const totalPages = Math.max(1, Math.ceil(count / pageSize));
    const currentPage = Math.min(page, totalPages);
    const limitPlaceholder = values.length + 1;
    const offsetPlaceholder = values.length + 2;

    const result = await query<VehicleRow>(
      "SELECT id, slug, make, model, trim, model_year, price_amount::text, price_currency, " +
        "transmission, fuel_type, mileage_km, body_type, image_url, is_demo " +
        "FROM vehicles WHERE " + conditions.join(" AND ") +
        " ORDER BY " + orderBy +
        " LIMIT $" + limitPlaceholder + " OFFSET $" + offsetPlaceholder,
      [...values, pageSize, (currentPage - 1) * pageSize],
    );

    return jsonResponse(request, {
      vehicles: result.rows,
      count,
      page: currentPage,
      pageSize,
      totalPages,
      facets: facetsResult ? {
        makes: facetsResult.rows[0]?.makes || [],
        bodyTypes: facetsResult.rows[0]?.body_types || [],
        transmissions: facetsResult.rows[0]?.transmissions || [],
        fuelTypes: facetsResult.rows[0]?.fuel_types || [],
        years: facetsResult.rows[0]?.years || [],
      } : undefined,
    });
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
