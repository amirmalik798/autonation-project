import { NextRequest } from "next/server";
import type { QueryResultRow } from "pg";
import { query } from "../../lib/db";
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
  return value.trim().replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").slice(0, maxLength);
}

export async function POST(request: NextRequest) {
  let body: InquiryInput;
  try {
    body = (await request.json()) as InquiryInput;
  } catch {
    return jsonResponse(request, { message: "Please submit a valid JSON request." }, 400);
  }

  const fullName = cleanText(body.fullName, 120);
  const email = cleanText(body.email, 254).toLowerCase();
  const phone = cleanText(body.phone, 40);
  const interest = cleanText(body.interest, 80) || "General enquiry";
  const message = cleanText(body.message, 2000);
  const source = cleanText(body.source, 80) || "homepage";

  if (fullName.length < 2) {
    return jsonResponse(request, { message: "Please enter your name." }, 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse(request, { message: "Please enter a valid email address." }, 400);
  }
  if (phone.replace(/\D/g, "").length < 7) {
    return jsonResponse(request, { message: "Please enter a valid phone number." }, 400);
  }
  if (message.length < 5) {
    return jsonResponse(request, { message: "Please add a short message." }, 400);
  }
  if (body.consent !== true) {
    return jsonResponse(request, { message: "Please confirm that we may contact you about this enquiry." }, 400);
  }

  try {
    const result = await query<QueryResultRow & { id: string; created_at: Date }>(
      `INSERT INTO inquiries (full_name, email, phone, interest, message, consent_received, source)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, created_at`,
      [fullName, email, phone, interest, message, true, source],
    );

    return jsonResponse(request, {
      message: "Your enquiry has been received.",
      inquiryId: result.rows[0]?.id,
      receivedAt: result.rows[0]?.created_at,
    }, 201);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown database error";
    return jsonResponse(request, {
      message: "We could not save your enquiry right now. Please try again shortly.",
      detail: process.env.NODE_ENV === "production" ? undefined : detail,
    }, 503);
  }
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}
