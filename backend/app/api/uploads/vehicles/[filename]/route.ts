import { NextRequest } from "next/server";
import { readVehicleImage } from "../../../../../lib/vehicle-uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ filename: string }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  const { filename } = await context.params;
  const image = await readVehicleImage(filename);
  if (!image) return new Response("Image not found", { status: 404 });

  return new Response(new Uint8Array(image.buffer), {
    status: 200,
    headers: {
      "Content-Type": image.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "cross-origin",
    },
  });
}
