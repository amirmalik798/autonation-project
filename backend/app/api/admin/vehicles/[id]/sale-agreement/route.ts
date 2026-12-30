import { NextRequest } from "next/server";
import { getPool } from "../../../../../lib/db";
import { readAdminSession } from "../../../../../lib/admin-auth";
import { jsonResponse } from "../../../../../lib/http";
import { readSaleAgreement } from "../../../../../lib/vehicle-sale-uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function GET(request: NextRequest, context: RouteContext) {
  if (!readAdminSession(request)) {
    return jsonResponse(request, { message: "Admin authentication required." }, 401);
  }

  const { id } = await context.params;
  if (!isUuid(id)) return jsonResponse(request, { message: "Invalid vehicle ID." }, 400);

  try {
    const result = await getPool().query(
      "SELECT s.agreement_file_name FROM vehicle_sales s " +
      "INNER JOIN vehicles v ON v.id = s.vehicle_id " +
      "WHERE s.vehicle_id = $1 AND v.status = 'sold' LIMIT 1",
      [id],
    );
    if (!result.rowCount) return jsonResponse(request, { message: "Sale agreement not found." }, 404);

    const agreement = await readSaleAgreement(String(result.rows[0].agreement_file_name));
    if (!agreement) return jsonResponse(request, { message: "Sale agreement file is missing." }, 404);

    return new Response(new Uint8Array(agreement.buffer), {
      status: 200,
      headers: {
        "Content-Type": agreement.contentType,
        "Content-Disposition": "inline; filename=\"sale-agreement\"",
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-site",
      },
    });
  } catch {
    return jsonResponse(request, { message: "Could not load the sale agreement." }, 503);
  }
}
