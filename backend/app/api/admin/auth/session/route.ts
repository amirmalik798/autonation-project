import { NextRequest } from "next/server";
import { readAdminSession, isAdminConfigured } from "../../../../lib/admin-auth";
import { jsonResponse } from "../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!isAdminConfigured()) {
    return jsonResponse(request, { authenticated: false, configured: false }, 200);
  }
  const session = readAdminSession(request);
  return jsonResponse(request, {
    authenticated: Boolean(session),
    email: session?.email,
  }, session ? 200 : 401);
}
