import { NextRequest } from "next/server";
import { clearAdminCookieOptions, isTrustedAdminOrigin } from "../../../../lib/admin-auth";
import { jsonResponse, optionsResponse } from "../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isTrustedAdminOrigin(request)) return jsonResponse(request, { message: "Request origin is not allowed." }, 403);
  const response = jsonResponse(request, { authenticated: false });
  response.cookies.set("autonation_admin_session", "", clearAdminCookieOptions());
  return response;
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}
