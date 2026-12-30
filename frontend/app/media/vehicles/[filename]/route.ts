import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ filename: string }>;
};

const IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);
const SAFE_FILENAME = /^[0-9a-f-]{36}\.(jpg|png|webp|avif)$/i;

function backendBaseUrl() {
  return (
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    "http://localhost:3002"
  ).replace(/\/$/, "");
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const { filename } = await context.params;
  if (!SAFE_FILENAME.test(filename)) {
    return new Response("Invalid vehicle image name", { status: 400 });
  }

  try {
    const upstream = await fetch(
      backendBaseUrl() + "/api/uploads/vehicles/" + filename,
      { cache: "no-store" },
    );

    if (!upstream.ok) {
      return new Response(
        upstream.status === 404 ? "Vehicle image not found" : "Vehicle image service unavailable",
        {
          status: upstream.status === 404 ? 404 : 502,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }

    const contentType = (upstream.headers.get("content-type") || "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (!IMAGE_TYPES.has(contentType)) {
      return new Response("Invalid vehicle image response", { status: 502 });
    }

    const image = await upstream.arrayBuffer();
    return new Response(image, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch {
    return new Response("Vehicle image service unavailable", {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
