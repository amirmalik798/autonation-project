import { NextRequest } from "next/server";
import type { PoolClient, QueryResultRow } from "pg";
import { getPool, query } from "../../../lib/db";
import { isTrustedAdminOrigin, readAdminSession } from "../../../lib/admin-auth";
import { jsonResponse, optionsResponse } from "../../../lib/http";
import { deleteVehicleImage, saveVehicleImages } from "../../../lib/vehicle-uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AdminVehicleRow = QueryResultRow & {
  id: string;
  slug: string;
  make: string;
  model: string;
  trim: string | null;
  vehicle_identifier: string | null;
  model_year: number;
  price_amount: string | null;
  price_currency: string;
  transmission: string | null;
  fuel_type: string | null;
  mileage_km: number | null;
  body_type: string | null;
  image_url: string;
  is_featured: boolean;
  is_demo: boolean;
  status: string;
  description: string | null;
  condition: string;
  engine: string | null;
  drivetrain: string | null;
  exterior_color: string | null;
  interior_color: string | null;
  seats: number | null;
  doors: number | null;
  features: string[];
  images: Array<{ id: string; image_url: string; alt_text: string | null; sort_order: number; is_primary: boolean }>;
};

function text(form: FormData, name: string, maximum = 500) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim().slice(0, maximum) : "";
}

function parseVehicle(form: FormData) {
  const make = text(form, "make", 80);
  const model = text(form, "model", 100);
  const year = Number(text(form, "model_year", 4));
  const priceRaw = text(form, "price_amount", 20);
  const price = priceRaw ? Number(priceRaw) : null;
  const mileageRaw = text(form, "mileage_km", 12);
  const mileage = mileageRaw ? Number(mileageRaw) : null;
  const seatsRaw = text(form, "seats", 3);
  const doorsRaw = text(form, "doors", 3);
  const seats = seatsRaw ? Number(seatsRaw) : null;
  const doors = doorsRaw ? Number(doorsRaw) : null;
  const condition = text(form, "condition", 20) || "used";
  const status = text(form, "status", 20) || "available";
  const currency = (text(form, "price_currency", 3) || "RWF").toUpperCase();

  if (!make || !model) throw new Error("Vehicle make and model are required.");
  if (!Number.isInteger(year) || year < 1950 || year > 2100) throw new Error("Enter a valid model year.");
  if (price !== null && (!Number.isFinite(price) || price < 0)) throw new Error("Enter a valid price.");
  if (mileage !== null && (!Number.isInteger(mileage) || mileage < 0 || mileage > 2_000_000)) throw new Error("Enter valid mileage in kilometres.");
  if (seats !== null && (!Number.isInteger(seats) || seats < 1 || seats > 100)) throw new Error("Enter a valid seat count.");
  if (doors !== null && (!Number.isInteger(doors) || doors < 1 || doors > 20)) throw new Error("Enter a valid door count.");
  if (!["new", "used", "certified"].includes(condition)) throw new Error("Choose a valid vehicle condition.");
  if (!["available", "reserved", "sold", "hidden"].includes(status)) throw new Error("Choose a valid listing status.");
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Use a three-letter currency code.");

  const features = text(form, "features", 4000)
    .split("\n")
    .map((item) => item.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, 30);

  return {
    make,
    model,
    trim: text(form, "trim", 120) || null,
    vehicleIdentifier: text(form, "vehicle_identifier", 60).toUpperCase() || null,
    modelYear: year,
    priceAmount: price,
    priceCurrency: currency,
    transmission: text(form, "transmission", 40) || null,
    fuelType: text(form, "fuel_type", 40) || null,
    mileageKm: mileage,
    bodyType: text(form, "body_type", 40) || null,
    description: text(form, "description", 5000) || null,
    condition,
    engine: text(form, "engine", 80) || null,
    drivetrain: text(form, "drivetrain", 40) || null,
    exteriorColor: text(form, "exterior_color", 50) || null,
    interiorColor: text(form, "interior_color", 50) || null,
    seats,
    doors,
    features,
    status,
    isFeatured: form.get("is_featured") === "on",
  };
}

function makeSlug(make: string, model: string, year: number) {
  const normalized = (year + "-" + make + "-" + model)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return normalized + "-" + crypto.randomUUID().slice(0, 8);
}

function uploadedFiles(form: FormData) {
  return form.getAll("images").filter((value): value is File =>
    typeof value !== "string" && value.size > 0
  );
}

export async function GET(request: NextRequest) {
  const session = readAdminSession(request);
  if (!session) return jsonResponse(request, { message: "Admin authentication required." }, 401);

  try {
    const search = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 100);
    const status = (request.nextUrl.searchParams.get("status") || "").trim();
    const values: unknown[] = [];
    const where: string[] = [];

    if (search) {
      values.push("%" + search + "%");
      where.push("(v.make ILIKE $" + values.length + " OR v.model ILIKE $" + values.length + " OR v.slug ILIKE $" + values.length + " OR COALESCE(v.vehicle_identifier, '') ILIKE $" + values.length + ")");
    }
    if (["available", "reserved", "sold", "hidden"].includes(status)) {
      values.push(status);
      where.push("v.status = $" + values.length);
    }

    const result = await query<AdminVehicleRow>(
      "SELECT v.id, v.slug, v.make, v.model, v.trim, v.vehicle_identifier, v.model_year, v.price_amount::text, " +
      "v.price_currency, v.transmission, v.fuel_type, v.mileage_km, v.body_type, v.image_url, " +
      "v.is_featured, v.is_demo, v.status, v.description, v.condition, v.engine, v.drivetrain, " +
      "v.exterior_color, v.interior_color, v.seats, v.doors, v.features, " +
      "COALESCE((SELECT json_agg(json_build_object('id', i.id, 'image_url', i.image_url, 'alt_text', i.alt_text, 'sort_order', i.sort_order, 'is_primary', i.is_primary) ORDER BY i.sort_order, i.created_at) FROM vehicle_images i WHERE i.vehicle_id = v.id), '[]'::json) AS images " +
      "FROM vehicles v " + (where.length ? "WHERE " + where.join(" AND ") : "") +
      " ORDER BY v.updated_at DESC LIMIT 250",
      values,
    );

    return jsonResponse(request, {
      vehicles: result.rows,
      count: result.rowCount || 0,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown database error";
    return jsonResponse(request, {
      message: "Could not load vehicle management data. Check that the vehicle administration migration has been applied.",
      detail: process.env.NODE_ENV === "production" ? undefined : detail,
    }, 503);
  }
}

export async function POST(request: NextRequest) {
  if (!isTrustedAdminOrigin(request)) return jsonResponse(request, { message: "Request origin is not allowed." }, 403);
  const session = readAdminSession(request);
  if (!session) return jsonResponse(request, { message: "Admin authentication required." }, 401);

  let saved: Awaited<ReturnType<typeof saveVehicleImages>> = [];
  let client: PoolClient | null = null;
  try {
    const form = await request.formData();
    const vehicle = parseVehicle(form);
    const files = uploadedFiles(form);
    if (files.length === 0) throw new Error("Upload at least one vehicle photo.");
    saved = await saveVehicleImages(files);

    client = await getPool().connect();
    await client.query("BEGIN");
    const slug = makeSlug(vehicle.make, vehicle.model, vehicle.modelYear);
    const inserted = await client.query(
      "INSERT INTO vehicles (slug, make, model, trim, model_year, price_amount, price_currency, transmission, fuel_type, mileage_km, body_type, image_url, is_featured, is_demo, status, description, condition, engine, drivetrain, exterior_color, interior_color, seats, doors, features, vehicle_identifier) " +
      "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,FALSE,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24) RETURNING id",
      [slug, vehicle.make, vehicle.model, vehicle.trim, vehicle.modelYear, vehicle.priceAmount, vehicle.priceCurrency,
        vehicle.transmission, vehicle.fuelType, vehicle.mileageKm, vehicle.bodyType, saved[0].imageUrl,
        vehicle.isFeatured, vehicle.status, vehicle.description, vehicle.condition, vehicle.engine,
        vehicle.drivetrain, vehicle.exteriorColor, vehicle.interiorColor, vehicle.seats, vehicle.doors,
        JSON.stringify(vehicle.features), vehicle.vehicleIdentifier],
    );
    const vehicleId = inserted.rows[0].id as string;
    for (let index = 0; index < saved.length; index += 1) {
      await client.query(
        "INSERT INTO vehicle_images (vehicle_id, image_url, alt_text, sort_order, is_primary) VALUES ($1,$2,$3,$4,$5)",
        [vehicleId, saved[index].imageUrl, vehicle.make + " " + vehicle.model, index, index === 0],
      );
    }
    await client.query("COMMIT");
    return jsonResponse(request, { message: "Vehicle created.", id: vehicleId, slug }, 201);
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => undefined);
    await Promise.all(saved.map((item) => deleteVehicleImage(item.imageUrl)));
    const message = error instanceof Error ? error.message : "Unable to create vehicle.";
    return jsonResponse(request, { message }, message.includes("required") || message.includes("valid") || message.includes("Upload") ? 400 : 503);
  } finally {
    client?.release();
  }
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}
