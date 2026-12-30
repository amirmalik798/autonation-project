import { NextRequest } from "next/server";
import type { PoolClient, QueryResultRow } from "pg";
import { getPool, query } from "../../../lib/db";
import { isTrustedAdminOrigin, readAdminSession } from "../../../lib/admin-auth";
import { jsonResponse, optionsResponse } from "../../../lib/http";
import { deleteVehicleImage, saveVehicleImages } from "../../../lib/vehicle-uploads";
import { deleteSaleAgreement, saveSaleAgreement } from "../../../lib/vehicle-sale-uploads";
import { parseVehicleSale } from "../../../lib/vehicle-sales";
import { persistVehicleSale } from "../../../lib/vehicle-installment-plans";
import { centsToMoneyString, MAX_MONEY_CENTS, parseMoneyToCents } from "../../../lib/money";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AdminVehicleRow = QueryResultRow & {
  id: string;
  slug: string;
  make: string;
  model: string;
  trim: string | null;
  vehicle_identifier: string | null;
  chassis_number: string | null;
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
  sale_buyer_name: string | null;
  sale_buyer_phone: string | null;
  sale_buyer_email: string | null;
  sale_price_amount: string | null;
  sale_price_words: string | null;
  sale_price_currency: string | null;
  sale_date: string | null;
  has_sale_agreement: boolean;
  payment_mode: "paid_in_full" | "installments";
  down_payment_amount: string;
  installment_frequency: string | null;
  installment_count: number | null;
  first_installment_date: string | null;
  has_installment_payments: boolean;
  down_payment_method: string | null;
  down_payment_reference: string | null;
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
  const priceCents = priceRaw ? parseMoneyToCents(priceRaw) : null;
  const price = priceRaw && priceCents !== null ? centsToMoneyString(priceCents) : null;
  const mileageRaw = text(form, "mileage_km", 12);
  const mileage = mileageRaw ? Number(mileageRaw) : null;
  const seatsRaw = text(form, "seats", 3);
  const doorsRaw = text(form, "doors", 3);
  const seats = seatsRaw ? Number(seatsRaw) : null;
  const doors = doorsRaw ? Number(doorsRaw) : null;
  const condition = text(form, "condition", 20) || "used";
  const status = text(form, "status", 20) || "available";
  const currency = (text(form, "price_currency", 3) || "RWF").toUpperCase();
  const sale = parseVehicleSale(form, status);

  if (!make || !model) throw new Error("Vehicle make and model are required.");
  if (!Number.isInteger(year) || year < 1950 || year > 2100) throw new Error("Enter a valid model year.");
  if (priceRaw && (priceCents === null || priceCents > MAX_MONEY_CENTS)) throw new Error("Enter a valid price with up to two decimal places.");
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
    chassisNumber: text(form, "chassis_number", 80).toUpperCase() || null,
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
    sale,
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
    const requestedPage = Number(request.nextUrl.searchParams.get("page") || 1);
    const page = Number.isInteger(requestedPage) ? Math.max(1, Math.min(10000, requestedPage)) : 1;
    const pageSize = 25;
    const requestedSort = (request.nextUrl.searchParams.get("sort") || "recently_updated").trim();
    const sortOptions: Record<string, string> = {
      recently_updated: "v.updated_at DESC, v.created_at DESC, v.id DESC",
      recently_added: "v.created_at DESC, v.id DESC",
      oldest_added: "v.created_at ASC, v.id ASC",
      year_desc: "v.model_year DESC, v.updated_at DESC, v.id DESC",
      year_asc: "v.model_year ASC, v.updated_at DESC, v.id DESC",
      price_asc: "v.price_amount ASC NULLS LAST, v.updated_at DESC, v.id DESC",
      price_desc: "v.price_amount DESC NULLS LAST, v.updated_at DESC, v.id DESC",
      make_asc: "v.make ASC, v.model ASC, v.updated_at DESC, v.id DESC",
    };
    const orderBy = sortOptions[requestedSort] || sortOptions.recently_updated;
    const values: unknown[] = [];
    const where: string[] = [];

    if (search) {
      values.push("%" + search + "%");
      where.push("(v.make ILIKE $" + values.length + " OR v.model ILIKE $" + values.length + " OR v.slug ILIKE $" + values.length + " OR COALESCE(v.vehicle_identifier, '') ILIKE $" + values.length + " OR COALESCE(v.chassis_number, '') ILIKE $" + values.length + ")");
    }
    if (["available", "reserved", "sold", "hidden"].includes(status)) {
      values.push(status);
      where.push("v.status = $" + values.length);
    }

    const filter = where.length ? "WHERE " + where.join(" AND ") + " " : "";
    const [countResult, statsResult] = await Promise.all([
      query<{ count: string }>(
        "SELECT COUNT(*)::text AS count FROM vehicles v " + filter,
        values,
      ),
      query<{
        total: string;
        available: string;
        reserved: string;
        sold: string;
      }>(
        "SELECT COUNT(*)::text AS total, " +
        "COUNT(*) FILTER (WHERE status = 'available')::text AS available, " +
        "COUNT(*) FILTER (WHERE status = 'reserved')::text AS reserved, " +
        "COUNT(*) FILTER (WHERE status = 'sold')::text AS sold " +
        "FROM vehicles",
      ),
    ]);

    const count = Number(countResult.rows[0]?.count || 0);
    const pages = Math.max(1, Math.ceil(count / pageSize));
    const currentPage = Math.min(page, pages);
    const listValues = [...values, pageSize, (currentPage - 1) * pageSize];
    const limitParameter = values.length + 1;
    const offsetParameter = values.length + 2;
    const result = await query<AdminVehicleRow>(
      "SELECT v.id, v.slug, v.make, v.model, v.trim, v.vehicle_identifier, v.chassis_number, v.model_year, v.price_amount::text, " +
      "v.price_currency, v.transmission, v.fuel_type, v.mileage_km, v.body_type, v.image_url, " +
      "v.is_featured, v.is_demo, v.status, v.description, v.condition, v.engine, v.drivetrain, " +
      "v.exterior_color, v.interior_color, v.seats, v.doors, v.features, " +
      "COALESCE((SELECT json_agg(json_build_object('id', i.id, 'image_url', i.image_url, 'alt_text', i.alt_text, 'sort_order', i.sort_order, 'is_primary', i.is_primary) ORDER BY i.sort_order, i.created_at) FROM vehicle_images i WHERE i.vehicle_id = v.id), '[]'::json) AS images, " +
      "s.buyer_name AS sale_buyer_name, s.buyer_phone AS sale_buyer_phone, s.buyer_email AS sale_buyer_email, " +
      "s.sale_price_amount::text AS sale_price_amount, s.sale_price_words, s.sale_price_currency AS sale_price_currency, " +
      "s.sale_date::text AS sale_date, (s.agreement_file_name IS NOT NULL) AS has_sale_agreement, " +
      "s.payment_mode, s.down_payment_amount::text AS down_payment_amount, s.installment_frequency, " +
      "s.installment_count, s.first_installment_date::text AS first_installment_date, " +
"(v.status = 'sold' OR s.vehicle_id IS NOT NULL OR " +
"EXISTS (SELECT 1 FROM vehicle_sale_installments i WHERE i.vehicle_id = v.id) OR " +
"EXISTS (SELECT 1 FROM vehicle_sale_payments p WHERE p.vehicle_id = v.id)) AS deletion_protected, " +
      "EXISTS (SELECT 1 FROM vehicle_sale_payments p WHERE p.vehicle_id = v.id) AS has_installment_payments, " +
      "(SELECT p.method FROM vehicle_sale_payments p WHERE p.vehicle_id = v.id AND p.payment_type = 'down_payment' ORDER BY p.created_at LIMIT 1) AS down_payment_method, " +
      "(SELECT p.reference FROM vehicle_sale_payments p WHERE p.vehicle_id = v.id AND p.payment_type = 'down_payment' ORDER BY p.created_at LIMIT 1) AS down_payment_reference " +
      "FROM vehicles v LEFT JOIN vehicle_sales s ON s.vehicle_id = v.id " + filter +
      "ORDER BY " + orderBy + " LIMIT $" + limitParameter + " OFFSET $" + offsetParameter,
      listValues,
    );

    const stats = statsResult.rows[0] || { total: "0", available: "0", reserved: "0", sold: "0" };
    return jsonResponse(request, {
      vehicles: result.rows,
      count,
      page: currentPage,
      pages,
      pageSize,
      stats: {
        total: Number(stats.total),
        available: Number(stats.available),
        reserved: Number(stats.reserved),
        sold: Number(stats.sold),
      },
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
  let savedAgreement: Awaited<ReturnType<typeof saveSaleAgreement>> | null = null;
  let client: PoolClient | null = null;
  try {
    const form = await request.formData();
    const vehicle = parseVehicle(form);
    const files = uploadedFiles(form);
    if (files.length === 0) throw new Error("Upload at least one vehicle photo.");
    if (vehicle.sale) {
      const agreementValue = form.get("sale_agreement");
      if (!agreementValue || typeof agreementValue === "string" || agreementValue.size === 0) {
        throw new Error("Upload a sale agreement picture before marking this vehicle sold.");
      }
      savedAgreement = await saveSaleAgreement(agreementValue);
    }
    saved = await saveVehicleImages(files);

    client = await getPool().connect();
    await client.query("BEGIN");
    const slug = makeSlug(vehicle.make, vehicle.model, vehicle.modelYear);
    const inserted = await client.query(
      "INSERT INTO vehicles (slug, make, model, trim, model_year, price_amount, price_currency, transmission, fuel_type, mileage_km, body_type, image_url, is_featured, is_demo, status, description, condition, engine, drivetrain, exterior_color, interior_color, seats, doors, features, vehicle_identifier, chassis_number) " +
      "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,FALSE,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25) RETURNING id",
      [slug, vehicle.make, vehicle.model, vehicle.trim, vehicle.modelYear, vehicle.priceAmount, vehicle.priceCurrency,
        vehicle.transmission, vehicle.fuelType, vehicle.mileageKm, vehicle.bodyType, saved[0].imageUrl,
        vehicle.isFeatured, vehicle.status, vehicle.description, vehicle.condition, vehicle.engine,
        vehicle.drivetrain, vehicle.exteriorColor, vehicle.interiorColor, vehicle.seats, vehicle.doors,
        JSON.stringify(vehicle.features), vehicle.vehicleIdentifier, vehicle.chassisNumber],
    );
    const vehicleId = inserted.rows[0].id as string;
    for (let index = 0; index < saved.length; index += 1) {
      await client.query(
        "INSERT INTO vehicle_images (vehicle_id, image_url, alt_text, sort_order, is_primary) VALUES ($1,$2,$3,$4,$5)",
        [vehicleId, saved[index].imageUrl, vehicle.make + " " + vehicle.model, index, index === 0],
      );
    }
    if (vehicle.sale && savedAgreement) {
      await persistVehicleSale(
        client,
        vehicleId,
        { ...vehicle.sale, agreementFilename: savedAgreement.filename },
        session.email,
      );
    }
    await client.query("COMMIT");
    return jsonResponse(request, { message: "Vehicle created.", id: vehicleId, slug }, 201);
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => undefined);
    await Promise.all(saved.map((item) => deleteVehicleImage(item.imageUrl)));
    if (savedAgreement) await deleteSaleAgreement(savedAgreement.filename);
    const databaseError = error as { code?: string; constraint?: string };
    const chassisConflict = databaseError.code === "23505" && databaseError.constraint === "uq_vehicles_chassis_number_not_blank";
    const message = chassisConflict
      ? "This chassis number is already assigned to another vehicle."
      : error instanceof Error ? error.message : "Unable to create vehicle.";
    const statusCode = chassisConflict ? 409
      : message.includes("required") || message.includes("valid") || message.includes("Upload") ? 400 : 503;
    return jsonResponse(request, { message }, statusCode);
  } finally {
    client?.release();
  }
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}
