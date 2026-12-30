import { NextRequest } from "next/server";
import { clearAdminCookieOptions } from "../../../../lib/admin-auth";
import { jsonResponse, optionsResponse } from "../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const response = jsonResponse(request, { authenticated: false });
  response.cookies.set("autonation_admin_session", "", clearAdminCookieOptions());
  return response;
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}
