import { NextRequest } from "next/server";
import { getPool } from "../../../../lib/db";
import { isTrustedAdminOrigin, readAdminSession, verifyAdminCredentials } from "../../../../lib/admin-auth";
import { jsonResponse, optionsResponse } from "../../../../lib/http";
import { deleteVehicleImage, saveVehicleImages } from "../../../../lib/vehicle-uploads";
import { deleteSaleAgreement, saveSaleAgreement } from "../../../../lib/vehicle-sale-uploads";
import { parseVehicleSale } from "../../../../lib/vehicle-sales";
import { persistVehicleSale } from "../../../../lib/vehicle-installment-plans";
import { centsToMoneyString, MAX_MONEY_CENTS, parseMoneyToCents } from "../../../../lib/money";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const deletePasswordAttempts = new Map<string, { count: number; resetAt: number }>();
const DELETE_PASSWORD_WINDOW_MS = 15 * 60 * 1000;
const MAX_DELETE_PASSWORD_ATTEMPTS = 8;

function deleteAttemptKey(request: NextRequest) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") || "unknown";
}

type RouteContext = {
  params: Promise<{ id: string }>;
};

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function text(form: FormData, name: string, maximum = 500) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim().slice(0, maximum) : "";
}

export async function PUT(request: NextRequest, context: RouteContext) {
  if (!isTrustedAdminOrigin(request)) return jsonResponse(request, { message: "Request origin is not allowed." }, 403);
  const session = readAdminSession(request);
  if (!session) return jsonResponse(request, { message: "Admin authentication required." }, 401);
  const { id } = await context.params;
  if (!isUuid(id)) return jsonResponse(request, { message: "Invalid vehicle ID." }, 400);

  let saved: Awaited<ReturnType<typeof saveVehicleImages>> = [];
  let savedAgreement: Awaited<ReturnType<typeof saveSaleAgreement>> | null = null;
  let oldAgreementFilename: string | null = null;
  const client = await getPool().connect();
  let committed = false;

  try {
    const form = await request.formData();
    const make = text(form, "make", 80);
    const model = text(form, "model", 100);
    const modelYear = Number(text(form, "model_year", 4));
    const priceRaw = text(form, "price_amount", 20);
    const priceCents = priceRaw ? parseMoneyToCents(priceRaw) : null;
    const priceAmount = priceRaw && priceCents !== null ? centsToMoneyString(priceCents) : null;
    const mileageRaw = text(form, "mileage_km", 12);
    const mileageKm = mileageRaw ? Number(mileageRaw) : null;
    const seatsRaw = text(form, "seats", 3);
    const doorsRaw = text(form, "doors", 3);
    const seats = seatsRaw ? Number(seatsRaw) : null;
    const doors = doorsRaw ? Number(doorsRaw) : null;
    const condition = text(form, "condition", 20) || "used";
    const status = text(form, "status", 20) || "available";
    const currency = (text(form, "price_currency", 3) || "RWF").toUpperCase();
    const chassisNumber = text(form, "chassis_number", 80).toUpperCase() || null;

    if (!make || !model) throw new Error("Vehicle make and model are required.");
    if (!Number.isInteger(modelYear) || modelYear < 1950 || modelYear > 2100) throw new Error("Enter a valid model year.");
    if (priceRaw && (priceCents === null || priceCents > MAX_MONEY_CENTS)) throw new Error("Enter a valid price with up to two decimal places.");
    if (mileageKm !== null && (!Number.isInteger(mileageKm) || mileageKm < 0 || mileageKm > 2_000_000)) throw new Error("Enter valid mileage.");
    if (seats !== null && (!Number.isInteger(seats) || seats < 1 || seats > 100)) throw new Error("Enter a valid seat count.");
    if (doors !== null && (!Number.isInteger(doors) || doors < 1 || doors > 20)) throw new Error("Enter a valid door count.");
    if (!["new", "used", "certified"].includes(condition)) throw new Error("Choose a valid vehicle condition.");
    if (!["available", "reserved", "sold", "hidden"].includes(status)) throw new Error("Choose a valid listing status.");
    if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Use a three-letter currency code.");
    const sale = parseVehicleSale(form, status);

    const features = text(form, "features", 4000).split("\n").map((item) => item.trim().slice(0, 120)).filter(Boolean).slice(0, 30);
    const files = form.getAll("images").filter((value): value is File => typeof value !== "string" && value.size > 0);
    const removeIds = form.getAll("removeImageIds").filter((value): value is string => typeof value === "string" && isUuid(value));
    const primaryImageId = text(form, "primaryImageId", 36);
    const agreementValue = form.get("sale_agreement");
    if (sale && agreementValue && typeof agreementValue !== "string" && agreementValue.size > 0) {
      savedAgreement = await saveSaleAgreement(agreementValue);
    }

    saved = await saveVehicleImages(files);

    await client.query("BEGIN");
    const currentVehicle = await client.query<{ status: string }>(
      "SELECT status FROM vehicles WHERE id = $1 FOR UPDATE",
      [id],
    );
    if (!currentVehicle.rows[0]) throw new Error("Vehicle not found.");

    const currentSale = await client.query(
      "SELECT agreement_file_name FROM vehicle_sales WHERE vehicle_id = $1 FOR UPDATE",
      [id],
    );
    if ((currentVehicle.rows[0].status === "sold" || currentSale.rowCount > 0) && status !== "sold") {
      throw new Error("A vehicle with a completed sale record cannot be moved out of Sold. A sale reversal must be handled as a separate financial process.");
    }
    oldAgreementFilename = currentSale.rows[0]?.agreement_file_name
      ? String(currentSale.rows[0].agreement_file_name)
      : null;
    const current = await client.query(
      "SELECT id, image_url, is_primary FROM vehicle_images WHERE vehicle_id = $1 FOR UPDATE",
      [id],
    );
    if (current.rowCount === 0) {
      // Older records are brought into the gallery on their first edit.
      const vehicleResult = await client.query("SELECT image_url FROM vehicles WHERE id = $1 FOR UPDATE", [id]);
      if (vehicleResult.rowCount === 0) {
        await client.query("ROLLBACK");
        await Promise.all(saved.map((item) => deleteVehicleImage(item.imageUrl)));
        if (savedAgreement) await deleteSaleAgreement(savedAgreement.filename);
        return jsonResponse(request, { message: "Vehicle not found." }, 404);
      }
      await client.query(
        "INSERT INTO vehicle_images (vehicle_id, image_url, sort_order, is_primary) VALUES ($1,$2,0,TRUE)",
        [id, vehicleResult.rows[0].image_url],
      );
    }

    const imageRows = await client.query(
      "SELECT id, image_url, is_primary FROM vehicle_images WHERE vehicle_id = $1 ORDER BY sort_order FOR UPDATE",
      [id],
    );
    const removedRows = imageRows.rows.filter((row) => removeIds.includes(String(row.id)));
    const remainingRows = imageRows.rows.filter((row) => !removeIds.includes(String(row.id)));
    if (remainingRows.length + saved.length === 0) throw new Error("A vehicle must keep at least one photo.");

    if (sale) {
      const agreementFilename = savedAgreement?.filename || oldAgreementFilename;
      if (!agreementFilename) throw new Error("Upload a sale agreement picture before marking this vehicle sold.");
      await persistVehicleSale(
        client,
        id,
        { ...sale, agreementFilename },
        session.email,
      );
    }

    await client.query(
      "UPDATE vehicles SET make=$1, model=$2, trim=$3, model_year=$4, price_amount=$5, price_currency=$6, " +
      "transmission=$7, fuel_type=$8, mileage_km=$9, body_type=$10, is_featured=$11, status=$12, description=$13, " +
      "condition=$14, engine=$15, drivetrain=$16, exterior_color=$17, interior_color=$18, seats=$19, doors=$20, " +
      "features=$21::jsonb, vehicle_identifier=$22, chassis_number=$23, updated_at=NOW() WHERE id=$24",
      [make, model, text(form, "trim", 120) || null, modelYear, priceAmount, currency,
        text(form, "transmission", 40) || null, text(form, "fuel_type", 40) || null, mileageKm,
        text(form, "body_type", 40) || null, form.get("is_featured") === "on", status,
        text(form, "description", 5000) || null, condition, text(form, "engine", 80) || null,
        text(form, "drivetrain", 40) || null, text(form, "exterior_color", 50) || null,
        text(form, "interior_color", 50) || null, seats, doors, JSON.stringify(features),
        text(form, "vehicle_identifier", 60).toUpperCase() || null, chassisNumber, id],
    );

    for (const imageId of removeIds) {
      await client.query("DELETE FROM vehicle_images WHERE id=$1 AND vehicle_id=$2", [imageId, id]);
    }

    let order = remainingRows.length ? Math.max(...remainingRows.map((row) => Number(row.sort_order || 0))) + 1 : 0;
    const insertedRows: Array<{ id: string; image_url: string }> = [];
    for (const item of saved) {
      const result = await client.query(
        "INSERT INTO vehicle_images (vehicle_id, image_url, alt_text, sort_order, is_primary) VALUES ($1,$2,$3,$4,FALSE) RETURNING id,image_url",
        [id, item.imageUrl, make + " " + model, order++],
      );
      insertedRows.push(result.rows[0]);
    }

    const allImages = [
      ...remainingRows.map((row) => ({ id: String(row.id), image_url: String(row.image_url) })),
      ...insertedRows,
    ];
    const selectedImage = allImages.find((row) => row.id === primaryImageId) ||
      allImages.find((row) => remainingRows.some((old) => String(old.id) === row.id && Boolean(old.is_primary))) ||
      allImages[0];

    await client.query("UPDATE vehicle_images SET is_primary=FALSE WHERE vehicle_id=$1", [id]);
    await client.query("UPDATE vehicle_images SET is_primary=TRUE WHERE id=$1 AND vehicle_id=$2", [selectedImage.id, id]);
    await client.query("UPDATE vehicles SET image_url=$1 WHERE id=$2", [selectedImage.image_url, id]);

    await client.query("COMMIT");
    committed = true;
    await Promise.all(removedRows.map((row) => deleteVehicleImage(String(row.image_url))));
    if (oldAgreementFilename && savedAgreement && oldAgreementFilename !== savedAgreement.filename) {
      await deleteSaleAgreement(oldAgreementFilename);
    }
    return jsonResponse(request, { message: "Vehicle updated." });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    await Promise.all(saved.map((item) => deleteVehicleImage(item.imageUrl)));
    if (savedAgreement) await deleteSaleAgreement(savedAgreement.filename);
    const databaseError = error as { code?: string; constraint?: string };
    const chassisConflict = databaseError.code === "23505" && databaseError.constraint === "uq_vehicles_chassis_number_not_blank";
    const message = chassisConflict
      ? "This chassis number is already assigned to another vehicle."
      : error instanceof Error ? error.message : "Unable to update vehicle.";
    const statusCode = chassisConflict || message.includes("completed sale") ? 409
      : message.includes("required") || message.includes("valid") || message.includes("keep") || message.includes("smaller") || message.includes("Upload") ? 400
      : message === "Vehicle not found." ? 404
      : 503;
    return jsonResponse(request, { message }, statusCode);
  } finally {
    client.release();
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  if (!isTrustedAdminOrigin(request)) return jsonResponse(request, { message: "Request origin is not allowed." }, 403);
  const session = readAdminSession(request);
  if (!session) return jsonResponse(request, { message: "Admin authentication required." }, 401);

  const attemptKey = deleteAttemptKey(request);
  const now = Date.now();
  const previousAttempt = deletePasswordAttempts.get(attemptKey);
  if (previousAttempt && previousAttempt.resetAt > now && previousAttempt.count >= MAX_DELETE_PASSWORD_ATTEMPTS) {
    return jsonResponse(request, { message: "Too many password attempts. Try again in 15 minutes." }, 429);
  }

  let body: { password?: unknown };
  try {
    body = await request.json();
  } catch {
    return jsonResponse(request, { message: "Enter your administrator password to confirm deletion." }, 400);
  }
  const password = typeof body.password === "string" ? body.password.slice(0, 512) : "";
  if (!verifyAdminCredentials(session.email, password)) {
    const nextAttempt = previousAttempt && previousAttempt.resetAt > now
      ? { count: previousAttempt.count + 1, resetAt: previousAttempt.resetAt }
      : { count: 1, resetAt: now + DELETE_PASSWORD_WINDOW_MS };
    deletePasswordAttempts.set(attemptKey, nextAttempt);
    return jsonResponse(request, { message: "Administrator password is incorrect. The vehicle was not deleted." }, 401);
  }
  deletePasswordAttempts.delete(attemptKey);

  const { id } = await context.params;
  if (!isUuid(id)) return jsonResponse(request, { message: "Invalid vehicle ID." }, 400);

  try {
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      const protection = await client.query<{
        status: string;
        has_sale_record: boolean;
        has_installments: boolean;
        has_installment_payments: boolean;
      }>(
        "SELECT v.status, (s.vehicle_id IS NOT NULL) AS has_sale_record, " +
        "EXISTS (SELECT 1 FROM vehicle_sale_installments i WHERE i.vehicle_id = v.id) AS has_installments, " +
        "EXISTS (SELECT 1 FROM vehicle_sale_payments p WHERE p.vehicle_id = v.id) AS has_installment_payments " +
        "FROM vehicles v LEFT JOIN vehicle_sales s ON s.vehicle_id = v.id " +
        "WHERE v.id=$1 FOR UPDATE OF v",
        [id],
      );
      if (!protection.rowCount) {
        await client.query("ROLLBACK");
        return jsonResponse(request, { message: "Vehicle not found." }, 404);
      }
      const record = protection.rows[0];
      if (
        record.status === "sold" ||
        record.has_sale_record ||
        record.has_installments ||
        record.has_installment_payments
      ) {
        await client.query("ROLLBACK");
        return jsonResponse(request, {
          message: "This vehicle cannot be deleted because it has already been sold or has an installment plan or payment history. Keep the vehicle and its sales records intact.",
        }, 409);
      }
      const images = await client.query("SELECT image_url FROM vehicle_images WHERE vehicle_id=$1", [id]);
      const sale = await client.query("SELECT agreement_file_name FROM vehicle_sales WHERE vehicle_id=$1", [id]);
      const agreementFilename = sale.rows[0]?.agreement_file_name ? String(sale.rows[0].agreement_file_name) : null;
      const result = await client.query("DELETE FROM vehicles WHERE id=$1 RETURNING id", [id]);
      await client.query("COMMIT");
      if (!result.rowCount) return jsonResponse(request, { message: "Vehicle not found." }, 404);
      await Promise.all(images.rows.map((row) => deleteVehicleImage(String(row.image_url))));
      if (agreementFilename) await deleteSaleAgreement(agreementFilename);
      return jsonResponse(request, { message: "Vehicle deleted." });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  } catch {
    return jsonResponse(request, { message: "Could not delete this vehicle." }, 503);
  }
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}
