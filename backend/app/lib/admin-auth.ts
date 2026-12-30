import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

export const ADMIN_COOKIE_NAME = "autonation_admin_session";
const SESSION_SECONDS = 60 * 60 * 8;

type SessionPayload = {
  email: string;
  issuedAt: number;
  expiresAt: number;
};

function configuredValue(name: string) {
  return (process.env[name] || "").trim();
}

export function isAdminConfigured() {
  return Boolean(
    configuredValue("ADMIN_EMAIL") &&
    process.env.ADMIN_PASSWORD &&
    configuredValue("ADMIN_SESSION_SECRET").length >= 32
  );
}

function sign(value: string) {
  return createHmac("sha256", configuredValue("ADMIN_SESSION_SECRET"))
    .update(value)
    .digest("base64url");
}

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) {
    timingSafeEqual(leftBuffer, leftBuffer);
    return false;
  }
  return timingSafeEqual(leftBuffer, rightBuffer);
}

export function isTrustedAdminOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const allowed = (process.env.APP_ORIGINS || "http://localhost:3001")
    .split(",").map((value) => value.trim()).filter(Boolean);
  return allowed.includes(origin);
}

export function verifyAdminCredentials(email: string, password: string) {
  const expectedEmail = configuredValue("ADMIN_EMAIL").toLowerCase();
  const expectedPassword = process.env.ADMIN_PASSWORD || "";
  const emailMatches = safeEqual(email.trim().toLowerCase(), expectedEmail);
  const passwordMatches = safeEqual(password, expectedPassword);
  return isAdminConfigured() && emailMatches && passwordMatches;
}

export function createAdminSessionToken(email: string) {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    email: email.trim().toLowerCase(),
    issuedAt: now,
    expiresAt: now + SESSION_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return encoded + "." + sign(encoded);
}

export function readAdminSession(request: NextRequest): SessionPayload | null {
  if (!isAdminConfigured()) return null;

  const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return null;

  const [encoded, signature, extra] = token.split(".");
  if (!encoded || !signature || extra) return null;

  if (!safeEqual(signature, sign(encoded))) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    const now = Math.floor(Date.now() / 1000);
    if (
      typeof payload.email !== "string" ||
      payload.email !== configuredValue("ADMIN_EMAIL").toLowerCase() ||
      !Number.isInteger(payload.expiresAt) ||
      payload.expiresAt <= now ||
      !Number.isInteger(payload.issuedAt) ||
      payload.issuedAt > now + 60
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function adminCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_SECONDS,
  };
}

export function clearAdminCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 0,
  };
}
