import { NextRequest } from "next/server";
import { getPool } from "../../../lib/db";
import { isTrustedAdminOrigin, readAdminSession } from "../../../lib/admin-auth";
import { jsonResponse, optionsResponse } from "../../../lib/http";
import { deleteVehicleImage, saveVehicleImage } from "../../../lib/vehicle-uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clean(value: FormDataEntryValue | null, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function validEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
function validId(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function GET(request: NextRequest) {
  if (!readAdminSession(request)) return jsonResponse(request, { message: "Admin authentication required." }, 401);
  try {
    const result = await getPool().query(
      "SELECT id::text, name, address, contact_number, email, logo_url, is_active, created_at::text, updated_at::text " +
      "FROM companies ORDER BY is_active DESC, name ASC"
    );
    return jsonResponse(request, { companies: result.rows });
  } catch {
    return jsonResponse(request, { message: "Could not load companies. Apply database migration 009 first." }, 503);
  }
}

export async function POST(request: NextRequest) {
  if (!isTrustedAdminOrigin(request)) return jsonResponse(request, { message: "Request origin is not allowed." }, 403);
  if (!readAdminSession(request)) return jsonResponse(request, { message: "Admin authentication required." }, 401);
  let savedLogo: { imageUrl: string } | null = null;
  try {
    const form = await request.formData();
    const name = clean(form.get("name"), 160);
    const address = clean(form.get("address"), 500);
    const contact = clean(form.get("contact_number"), 40);
    const email = clean(form.get("email"), 254).toLowerCase();
    const logo = form.get("logo");
    if (!name || !address || !contact || !email) return jsonResponse(request, { message: "Company name, address, contact number and email are required." }, 400);
    if (!validEmail(email)) return jsonResponse(request, { message: "Enter a valid company email address." }, 400);
    if (logo && typeof logo !== "string" && logo.size > 0) savedLogo = await saveVehicleImage(logo);
    const result = await getPool().query(
      "INSERT INTO companies (name, address, contact_number, email, logo_url) VALUES ($1,$2,$3,$4,$5) " +
      "RETURNING id::text, name, address, contact_number, email, logo_url, is_active",
      [name, address, contact, email, savedLogo?.imageUrl || null]
    );
    return jsonResponse(request, { company: result.rows[0], message: "Company created." }, 201);
  } catch (error) {
    if (savedLogo) await deleteVehicleImage(savedLogo.imageUrl);
    const db = error as { code?: string };
    if (db.code === "23505") return jsonResponse(request, { message: "A company with this name already exists." }, 409);
    const message = error instanceof Error ? error.message : "Unable to create company.";
    return jsonResponse(request, { message }, 400);
  }
}

export async function PUT(request: NextRequest) {
  if (!isTrustedAdminOrigin(request)) return jsonResponse(request, { message: "Request origin is not allowed." }, 403);
  if (!readAdminSession(request)) return jsonResponse(request, { message: "Admin authentication required." }, 401);
  let newLogo: { imageUrl: string } | null = null;
  try {
    const form = await request.formData();
    const id = clean(form.get("id"), 36);
    const name = clean(form.get("name"), 160);
    const address = clean(form.get("address"), 500);
    const contact = clean(form.get("contact_number"), 40);
    const email = clean(form.get("email"), 254).toLowerCase();
    const active = clean(form.get("is_active"), 5) !== "false";
    const logo = form.get("logo");
    const keepLogo = clean(form.get("logo_url"), 500);
    if (!validId(id)) return jsonResponse(request, { message: "Invalid company ID." }, 400);
    if (!name || !address || !contact || !validEmail(email)) return jsonResponse(request, { message: "Enter a company name, address, contact number and valid email." }, 400);
    if (logo && typeof logo !== "string" && logo.size > 0) newLogo = await saveVehicleImage(logo);
    const result = await getPool().query(
      "UPDATE companies SET name=$2, address=$3, contact_number=$4, email=$5, logo_url=$6, is_active=$7, updated_at=NOW() " +
      "WHERE id=$1 RETURNING id::text, name, address, contact_number, email, logo_url, is_active",
      [id, name, address, contact, email, newLogo?.imageUrl || keepLogo || null, active]
    );
    if (!result.rowCount) {
      if (newLogo) await deleteVehicleImage(newLogo.imageUrl);
      return jsonResponse(request, { message: "Company not found." }, 404);
    }
    return jsonResponse(request, { company: result.rows[0], message: "Company updated." });
  } catch (error) {
    if (newLogo) await deleteVehicleImage(newLogo.imageUrl);
    const db = error as { code?: string };
    if (db.code === "23505") return jsonResponse(request, { message: "A company with this name already exists." }, 409);
    const message = error instanceof Error ? error.message : "Unable to update company.";
    return jsonResponse(request, { message }, 400);
  }
}

export async function DELETE(request: NextRequest) {
  if (!isTrustedAdminOrigin(request)) return jsonResponse(request, { message: "Request origin is not allowed." }, 403);
  if (!readAdminSession(request)) return jsonResponse(request, { message: "Admin authentication required." }, 401);
  const id = request.nextUrl.searchParams.get("id") || "";
  if (!validId(id)) return jsonResponse(request, { message: "Invalid company ID." }, 400);
  try {
    const used = await getPool().query("SELECT 1 FROM vehicle_sales WHERE company_id=$1 LIMIT 1", [id]);
    if (used.rowCount) return jsonResponse(request, { message: "This company is attached to saved sales and cannot be deleted. Deactivate it instead." }, 409);
    const result = await getPool().query("DELETE FROM companies WHERE id=$1 RETURNING logo_url", [id]);
    if (!result.rowCount) return jsonResponse(request, { message: "Company not found." }, 404);
    if (result.rows[0].logo_url) await deleteVehicleImage(String(result.rows[0].logo_url));
    return jsonResponse(request, { message: "Company deleted." });
  } catch {
    return jsonResponse(request, { message: "Could not delete this company." }, 503);
  }
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}
