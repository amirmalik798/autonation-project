import { NextRequest } from "next/server";
import { query } from "../../lib/db";
import { jsonResponse, optionsResponse } from "../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    await query("SELECT 1");
    return jsonResponse(request, {
      status: "ok",
      application: "autonation-rwanda-backend",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown database error";
    return jsonResponse(request, {
      status: "degraded",
      application: "autonation-rwanda-backend",
      database: "unavailable",
      message: process.env.NODE_ENV === "production" ? "Database connection unavailable" : message,
      timestamp: new Date().toISOString(),
    }, 503);
  }
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}
