import { NextRequest } from "next/server";
import type { PoolClient, QueryResultRow } from "pg";
import { getPool } from "../../lib/db";
import { jsonResponse, optionsResponse } from "../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type InquiryInput = {
  fullName?: unknown;
  email?: unknown;
  phone?: unknown;
  interest?: unknown;
  message?: unknown;
  consent?: unknown;
  source?: unknown;
};

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.trim().replace(/[\u0000-\u001F\u007F]/g, " ").slice(0, maxLength);
}

export async function POST(request: NextRequest) {
  let body: InquiryInput;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return jsonResponse(request, { message: "Please submit a valid JSON request." }, 400);
    }
    body = parsed as InquiryInput;
  } catch {
    return jsonResponse(request, { message: "Please submit a valid JSON request." }, 400);
  }

  const fullName = cleanText(body.fullName, 120);
  const email = cleanText(body.email, 254).toLowerCase();
  const phone = cleanText(body.phone, 40);
  const interest = cleanText(body.interest, 80) || "General enquiry";
  const message = cleanText(body.message, 2000);
  const source = cleanText(body.source, 80) || "homepage";

  if (fullName.length < 2) return jsonResponse(request, { message: "Please enter your name." }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse(request, { message: "Please enter a valid email address." }, 400);
  }
  if (phone.replace(/[^0-9]/g, "").length < 7) {
    return jsonResponse(request, { message: "Please enter a valid phone number." }, 400);
  }
  if (message.length < 5) return jsonResponse(request, { message: "Please add a short message." }, 400);
  if (body.consent !== true) {
    return jsonResponse(request, { message: "Please confirm that we may contact you about this enquiry." }, 400);
  }

  let client: PoolClient | null = null;
  try {
    client = await getPool().connect();
    await client.query("BEGIN");
    const result = await client.query<QueryResultRow & { id: string; created_at: Date }>(
      "INSERT INTO inquiries (full_name, email, phone, interest, message, consent_received, source) " +
      "VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, created_at",
      [fullName, email, phone, interest, message, true, source],
    );
    await client.query(
      "INSERT INTO inquiry_activities (inquiry_id, event_type, body) VALUES ($1, 'created', $2)",
      [result.rows[0].id, "Enquiry received via " + source],
    );
    await client.query("COMMIT");

    return jsonResponse(request, {
      message: "Your enquiry has been received.",
      inquiryId: result.rows[0]?.id,
      receivedAt: result.rows[0]?.created_at,
    }, 201);
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => undefined);
    const detail = error instanceof Error ? error.message : "Unknown database error";
    return jsonResponse(request, {
      message: "We could not save your enquiry right now. Please try again shortly.",
      detail: process.env.NODE_ENV === "production" ? undefined : detail,
    }, 503);
  } finally {
    client?.release();
  }
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}
