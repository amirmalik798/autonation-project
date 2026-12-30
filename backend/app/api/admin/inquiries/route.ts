import { NextRequest } from "next/server";
import type { QueryResultRow } from "pg";
import { query } from "../../../lib/db";
import { readAdminSession } from "../../../lib/admin-auth";
import { jsonResponse, optionsResponse } from "../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type InquiryRow = QueryResultRow & {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  interest: string;
  message: string;
  source: string;
  consent_received: boolean;
  status: "new" | "contacted" | "closed" | "spam";
  priority: "low" | "normal" | "high" | "urgent";
  assigned_to: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  last_contacted_at: Date | string | null;
};

const allowedStatuses = ["new", "contacted", "closed", "spam"];
const allowedPriorities = ["low", "normal", "high", "urgent"];

export async function GET(request: NextRequest) {
  const session = readAdminSession(request);
  if (!session) return jsonResponse(request, { message: "Admin authentication required." }, 401);

  try {
    const params = request.nextUrl.searchParams;
    const search = (params.get("q") || "").trim().slice(0, 120);
    const status = (params.get("status") || "all").trim();
    const priority = (params.get("priority") || "all").trim();
    const page = Math.max(1, Math.min(10000, Number.parseInt(params.get("page") || "1", 10) || 1));
    const pageSize = 25;
    const requestedSort = (params.get("sort") || "newest").trim();
    const sortOptions: Record<string, string> = {
      newest: "created_at DESC, id DESC",
      oldest: "created_at ASC, id ASC",
      updated: "updated_at DESC, created_at DESC, id DESC",
      priority: "CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END, created_at DESC, id DESC",
    };
    const orderBy = sortOptions[requestedSort] || sortOptions.newest;
    const values: unknown[] = [];
    const where: string[] = [];

    if (search) {
      values.push("%" + search + "%");
      const index = values.length;
      where.push("(full_name ILIKE $" + index + " OR email ILIKE $" + index +
        " OR phone ILIKE $" + index + " OR interest ILIKE $" + index +
        " OR message ILIKE $" + index + " OR id::text ILIKE $" + index + ")");
    }
    if (allowedStatuses.includes(status)) {
      values.push(status);
      where.push("status = $" + values.length);
    }
    if (allowedPriorities.includes(priority)) {
      values.push(priority);
      where.push("priority = $" + values.length);
    }

    const clause = where.length ? "WHERE " + where.join(" AND ") : "";
    const countResult = await query<QueryResultRow & { count: string }>(
      "SELECT COUNT(*)::text AS count FROM inquiries " + clause,
      values,
    );
    const count = Number(countResult.rows[0]?.count || 0);
    const pages = Math.max(1, Math.ceil(count / pageSize));
    const currentPage = Math.min(page, pages);
    const listValues = [...values, pageSize, (currentPage - 1) * pageSize];
    const listResult = await query<InquiryRow>(
      "SELECT id, full_name, email, phone, interest, message, source, consent_received, status, priority, assigned_to, " +
      "created_at, updated_at, last_contacted_at FROM inquiries " + clause +
      " ORDER BY " + orderBy + " LIMIT $" + (values.length + 1) + " OFFSET $" + (values.length + 2),
      listValues,
    );
    const statsResult = await query<QueryResultRow & {
      total: string;
      new_count: string;
      contacted_count: string;
      closed_count: string;
      spam_count: string;
      today_count: string;
      urgent_count: string;
    }>(
      "SELECT COUNT(*)::text AS total, " +
      "COUNT(*) FILTER (WHERE status = 'new')::text AS new_count, " +
      "COUNT(*) FILTER (WHERE status = 'contacted')::text AS contacted_count, " +
      "COUNT(*) FILTER (WHERE status = 'closed')::text AS closed_count, " +
      "COUNT(*) FILTER (WHERE status = 'spam')::text AS spam_count, " +
      "COUNT(*) FILTER (WHERE created_at >= (date_trunc('day', NOW() AT TIME ZONE 'Africa/Kigali') AT TIME ZONE 'Africa/Kigali'))::text AS today_count, " +
      "COUNT(*) FILTER (WHERE priority = 'urgent' AND status NOT IN ('closed','spam'))::text AS urgent_count " +
      "FROM inquiries",
    );

    const stats = statsResult.rows[0];
    return jsonResponse(request, {
      inquiries: listResult.rows,
      count,
      page: currentPage,
      pageSize,
      pages,
      stats: {
        total: Number(stats?.total || 0),
        new: Number(stats?.new_count || 0),
        contacted: Number(stats?.contacted_count || 0),
        closed: Number(stats?.closed_count || 0),
        spam: Number(stats?.spam_count || 0),
        today: Number(stats?.today_count || 0),
        urgent: Number(stats?.urgent_count || 0),
      },
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown database error";
    return jsonResponse(request, {
      message: "Could not load enquiry management data. Confirm that migration 003_inquiry_management.sql has been applied.",
      detail: process.env.NODE_ENV === "production" ? undefined : detail,
    }, 503);
  }
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}
