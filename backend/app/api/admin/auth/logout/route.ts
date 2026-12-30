import { NextRequest, NextResponse } from "next/server";
import { clearAdminCookieOptions } from "../../../../lib/admin-auth";
import { jsonResponse } from "../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const response = NextResponse.json({ authenticated: false }, { headers: {} });
  response.cookies.set("autonation_admin_session", "", clearAdminCookieOptions());
  const origin = request.headers.get("origin");
  if (origin) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Credentials", "true");
    response.headers.set("Vary", "Origin");
  }
  return response;
}
