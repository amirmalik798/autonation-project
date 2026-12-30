import { NextRequest, NextResponse } from "next/server";

function allowedOrigins() {
  return (process.env.APP_ORIGINS || "http://localhost:3001")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function corsHeaders(request: NextRequest): HeadersInit {
  const origin = request.headers.get("origin");
  const allowlist = allowedOrigins();
  const acceptedOrigin = origin && allowlist.includes(origin)
    ? origin
    : allowlist[0] || "http://localhost:3001";

  return {
    "Access-Control-Allow-Origin": acceptedOrigin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export function jsonResponse(request: NextRequest, body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: corsHeaders(request) });
}

export function optionsResponse(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}
