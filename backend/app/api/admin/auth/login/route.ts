import { NextRequest } from "next/server";
import {
  adminCookieOptions,
  createAdminSessionToken,
  isAdminConfigured,
  verifyAdminCredentials,
  isTrustedAdminOrigin,
} from "../../../../lib/admin-auth";
import { jsonResponse, optionsResponse } from "../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const attempts = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;

function clientKey(request: NextRequest) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") || "unknown";
}

export async function POST(request: NextRequest) {
  if (!isTrustedAdminOrigin(request)) return jsonResponse(request, { message: "Request origin is not allowed." }, 403);
  if (!isAdminConfigured()) {
    return jsonResponse(request, {
      message: "Admin access is not configured. Add ADMIN_EMAIL, ADMIN_PASSWORD and a 32-character ADMIN_SESSION_SECRET to the backend environment.",
    }, 503);
  }

  const key = clientKey(request);
  const now = Date.now();
  const attempt = attempts.get(key);
  if (attempt && attempt.resetAt > now && attempt.count >= MAX_ATTEMPTS) {
    return jsonResponse(request, { message: "Too many login attempts. Try again in 15 minutes." }, 429);
  }

  let body: { email?: unknown; password?: unknown };
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return jsonResponse(request, { message: "Submit a valid login request." }, 400);
    }
    body = parsed as { email?: unknown; password?: unknown };
  } catch {
    return jsonResponse(request, { message: "Submit a valid login request." }, 400);
  }

  const email = typeof body.email === "string" ? body.email.slice(0, 254) : "";
  const password = typeof body.password === "string" ? body.password.slice(0, 512) : "";

  if (!verifyAdminCredentials(email, password)) {
    const next = attempt && attempt.resetAt > now
      ? { count: attempt.count + 1, resetAt: attempt.resetAt }
      : { count: 1, resetAt: now + WINDOW_MS };
    attempts.set(key, next);
    return jsonResponse(request, { message: "Email or password is incorrect." }, 401);
  }

  attempts.delete(key);
  const response = jsonResponse(request, {
    authenticated: true,
    email: email.trim().toLowerCase(),
  });
  response.cookies.set("autonation_admin_session", createAdminSessionToken(email), adminCookieOptions());
  return response;
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}
