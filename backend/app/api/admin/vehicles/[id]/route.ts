import { NextRequest } from "next/server";
import { getPool } from "../../../../lib/db";
import { isTrustedAdminOrigin, readAdminSession } from "../../../../lib/admin-auth";
import { jsonResponse, optionsResponse } from "../../../../lib/http";
import { deleteVehicleImage, saveVehicleImages } from "../../../../lib/vehicle-uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
  if (!readAdminSession(request)) return jsonResponse(request, { message: "Admin authentication required." }, 401);
  const { id } = await context.params;
  if (!isUuid(id)) return jsonResponse(request, { message: "Invalid vehicle ID." }, 400);

  let saved: Awaited<ReturnType<typeof saveVehicleImages>> = [];
  const client = await getPool().connect();
  let committed = false;

  try {
    const form = await request.formData();
    const make = text(form, "make", 80);
    const model = text(form, "model", 100);
    const modelYear = Number(text(form, "model_year", 4));
    const priceRaw = text(form, "price_amount", 20);
    const priceAmount = priceRaw ? Number(priceRaw) : null;
    const mileageRaw = text(form, "mileage_km", 12);
    const mileageKm = mileageRaw ? Number(mileageRaw) : null;
    const seatsRaw = text(form, "seats", 3);
    const doorsRaw = text(form, "doors", 3);
    const seats = seatsRaw ? Number(seatsRaw) : null;
    const doors = doorsRaw ? Number(doorsRaw) : null;
    const condition = text(form, "condition", 20) || "used";
    const status = text(form, "status", 20) || "available";
    const currency = (text(form, "price_currency", 3) || "RWF").toUpperCase();

    if (!make || !model) throw new Error("Vehicle make and model are required.");
    if (!Number.isInteger(modelYear) || modelYear < 1950 || modelYear > 2100) throw new Error("Enter a valid model year.");
    if (priceAmount !== null && (!Number.isFinite(priceAmount) || priceAmount < 0)) throw new Error("Enter a valid price.");
    if (mileageKm !== null && (!Number.isInteger(mileageKm) || mileageKm < 0 || mileageKm > 2_000_000)) throw new Error("Enter valid mileage.");
    if (seats !== null && (!Number.isInteger(seats) || seats < 1 || seats > 100)) throw new Error("Enter a valid seat count.");
    if (doors !== null && (!Number.isInteger(doors) || doors < 1 || doors > 20)) throw new Error("Enter a valid door count.");
    if (!["new", "used", "certified"].includes(condition)) throw new Error("Choose a valid vehicle condition.");
    if (!["available", "reserved", "sold", "hidden"].includes(status)) throw new Error("Choose a valid listing status.");
    if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Use a three-letter currency code.");

    const features = text(form, "features", 4000).split("\n").map((item) => item.trim().slice(0, 120)).filter(Boolean).slice(0, 30);
    const files = form.getAll("images").filter((value): value is File => typeof value !== "string" && value.size > 0);
    const removeIds = form.getAll("removeImageIds").filter((value): value is string => typeof value === "string" && isUuid(value));
    const primaryImageId = text(form, "primaryImageId", 36);

    saved = await saveVehicleImages(files);

    await client.query("BEGIN");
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

    await client.query(
      "UPDATE vehicles SET make=$1, model=$2, trim=$3, model_year=$4, price_amount=$5, price_currency=$6, " +
      "transmission=$7, fuel_type=$8, mileage_km=$9, body_type=$10, is_featured=$11, status=$12, description=$13, " +
      "condition=$14, engine=$15, drivetrain=$16, exterior_color=$17, interior_color=$18, seats=$19, doors=$20, " +
      "features=$21::jsonb, vehicle_identifier=$22, updated_at=NOW() WHERE id=$23",
      [make, model, text(form, "trim", 120) || null, modelYear, priceAmount, currency,
        text(form, "transmission", 40) || null, text(form, "fuel_type", 40) || null, mileageKm,
        text(form, "body_type", 40) || null, form.get("is_featured") === "on", status,
        text(form, "description", 5000) || null, condition, text(form, "engine", 80) || null,
        text(form, "drivetrain", 40) || null, text(form, "exterior_color", 50) || null,
        text(form, "interior_color", 50) || null, seats, doors, JSON.stringify(features),
        text(form, "vehicle_identifier", 60).toUpperCase() || null, id],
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
    return jsonResponse(request, { message: "Vehicle updated." });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    await Promise.all(saved.map((item) => deleteVehicleImage(item.imageUrl)));
    const message = error instanceof Error ? error.message : "Unable to update vehicle.";
    return jsonResponse(request, { message }, message.includes("required") || message.includes("valid") || message.includes("keep") || message.includes("smaller") || message.includes("Upload") ? 400 : 503);
  } finally {
    client.release();
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  if (!isTrustedAdminOrigin(request)) return jsonResponse(request, { message: "Request origin is not allowed." }, 403);
  if (!readAdminSession(request)) return jsonResponse(request, { message: "Admin authentication required." }, 401);
  const { id } = await context.params;
  if (!isUuid(id)) return jsonResponse(request, { message: "Invalid vehicle ID." }, 400);

  try {
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      const images = await client.query("SELECT image_url FROM vehicle_images WHERE vehicle_id=$1", [id]);
      const result = await client.query("DELETE FROM vehicles WHERE id=$1 RETURNING id", [id]);
      await client.query("COMMIT");
      if (!result.rowCount) return jsonResponse(request, { message: "Vehicle not found." }, 404);
      await Promise.all(images.rows.map((row) => deleteVehicleImage(String(row.image_url))));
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
