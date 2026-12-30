import { NextRequest } from "next/server";
import type { PoolClient, QueryResultRow } from "pg";
import { getPool } from "../../../../lib/db";
import { isTrustedAdminOrigin, readAdminSession } from "../../../../lib/admin-auth";
import { jsonResponse, optionsResponse } from "../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };
type InquiryRow = QueryResultRow & {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  interest: string;
  message: string;
  source: string;
  consent_received: boolean;
  status: string;
  priority: string;
  assigned_to: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  last_contacted_at: Date | string | null;
};
type ActivityRow = QueryResultRow & {
  id: string;
  event_type: string;
  body: string;
  actor_email: string | null;
  created_at: Date | string;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest, context: RouteContext) {
  const session = readAdminSession(request);
  if (!session) return jsonResponse(request, { message: "Admin authentication required." }, 401);

  const { id } = await context.params;
  if (!uuidPattern.test(id)) return jsonResponse(request, { message: "Invalid enquiry reference." }, 400);

  try {
    const pool = getPool();
    const result = await pool.query<InquiryRow>(
      "SELECT id, full_name, email, phone, interest, message, source, consent_received, status, priority, assigned_to, " +
      "created_at, updated_at, last_contacted_at FROM inquiries WHERE id = $1",
      [id],
    );
    if (!result.rows[0]) return jsonResponse(request, { message: "Enquiry not found." }, 404);

    const activityResult = await pool.query<ActivityRow>(
      "SELECT id, event_type, body, actor_email, created_at FROM inquiry_activities " +
      "WHERE inquiry_id = $1 ORDER BY created_at DESC LIMIT 60",
      [id],
    );
    return jsonResponse(request, { inquiry: result.rows[0], activities: activityResult.rows });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown database error";
    return jsonResponse(request, {
      message: "Could not load this enquiry. Confirm that migration 003_inquiry_management.sql has been applied.",
      detail: process.env.NODE_ENV === "production" ? undefined : detail,
    }, 503);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  if (!isTrustedAdminOrigin(request)) return jsonResponse(request, { message: "Request origin is not allowed." }, 403);
  const session = readAdminSession(request);
  if (!session) return jsonResponse(request, { message: "Admin authentication required." }, 401);

  const { id } = await context.params;
  if (!uuidPattern.test(id)) return jsonResponse(request, { message: "Invalid enquiry reference." }, 400);

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return jsonResponse(request, { message: "Please submit a valid update." }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse(request, { message: "Please submit a valid JSON request." }, 400);
  }

  const changes: Array<{ column: string; value: unknown; event: string; description: (previous: unknown) => string }> = [];
  if (Object.prototype.hasOwnProperty.call(body, "status")) {
    const value = body.status;
    if (typeof value !== "string" || !["new", "contacted", "closed", "spam"].includes(value)) {
      return jsonResponse(request, { message: "Choose a valid enquiry status." }, 400);
    }
    changes.push({ column: "status", value, event: "status", description: (previous) => "Status changed from " + previous + " to " + value + "." });
  }
  if (Object.prototype.hasOwnProperty.call(body, "priority")) {
    const value = body.priority;
    if (typeof value !== "string" || !["low", "normal", "high", "urgent"].includes(value)) {
      return jsonResponse(request, { message: "Choose a valid priority." }, 400);
    }
    changes.push({ column: "priority", value, event: "priority", description: (previous) => "Priority changed from " + previous + " to " + value + "." });
  }
  if (Object.prototype.hasOwnProperty.call(body, "assignedTo")) {
    const raw = body.assignedTo;
    if (raw !== null && typeof raw !== "string") {
      return jsonResponse(request, { message: "Assignee must be a name or email address." }, 400);
    }
    const value = typeof raw === "string" ? raw.trim().slice(0, 160) || null : null;
    changes.push({ column: "assigned_to", value, event: "assignment", description: (previous) => value ? "Assigned to " + value + "." : "Assignment cleared." });
  }

  const note = typeof body.note === "string"
    ? body.note.trim().replace(/[\u0000-\u001F\u007F]/g, " ").slice(0, 3000)
    : "";
  if (body.note !== undefined && note.length < 2) {
    return jsonResponse(request, { message: "Add a note with at least two characters." }, 400);
  }
  if (changes.length === 0 && !note) {
    return jsonResponse(request, { message: "There is no update to save." }, 400);
  }

  let client: PoolClient | null = null;
  try {
    client = await getPool().connect();
    await client.query("BEGIN");
    const currentResult = await client.query<InquiryRow>(
      "SELECT id, full_name, email, phone, interest, message, source, status, priority, assigned_to, " +
      "created_at, updated_at, last_contacted_at FROM inquiries WHERE id = $1 FOR UPDATE",
      [id],
    );
    const current = currentResult.rows[0];
    if (!current) {
      await client.query("ROLLBACK");
      return jsonResponse(request, { message: "Enquiry not found." }, 404);
    }

    const assignments: string[] = [];
    const values: unknown[] = [];
    const activityItems: Array<{ event: string; body: string }> = [];
    for (const change of changes) {
      const previous = current[change.column as keyof InquiryRow];
      if (previous === change.value) continue;
      values.push(change.value);
      assignments.push(change.column + " = $" + values.length);
      activityItems.push({ event: change.event, body: change.description(previous) });
      if (change.column === "status" && change.value === "contacted") {
        assignments.push("last_contacted_at = NOW()");
      }
    }

    if (assignments.length || note) {
      assignments.push("updated_at = NOW()");
      values.push(id);
      await client.query(
        "UPDATE inquiries SET " + assignments.join(", ") + " WHERE id = $" + values.length,
        values,
      );
    }

    for (const item of activityItems) {
      await client.query(
        "INSERT INTO inquiry_activities (inquiry_id, event_type, body, actor_email) VALUES ($1,$2,$3,$4)",
        [id, item.event, item.body, session.email],
      );
    }
    if (note) {
      await client.query(
        "INSERT INTO inquiry_activities (inquiry_id, event_type, body, actor_email) VALUES ($1,'note',$2,$3)",
        [id, note, session.email],
      );
    }

    const updatedResult = await client.query<InquiryRow>(
      "SELECT id, full_name, email, phone, interest, message, source, status, priority, assigned_to, " +
      "created_at, updated_at, last_contacted_at FROM inquiries WHERE id = $1",
      [id],
    );
    const activitiesResult = await client.query<ActivityRow>(
      "SELECT id, event_type, body, actor_email, created_at FROM inquiry_activities " +
      "WHERE inquiry_id = $1 ORDER BY created_at DESC LIMIT 60",
      [id],
    );
    await client.query("COMMIT");
    return jsonResponse(request, { message: "Enquiry updated.", inquiry: updatedResult.rows[0], activities: activitiesResult.rows });
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => undefined);
    const detail = error instanceof Error ? error.message : "Unknown database error";
    return jsonResponse(request, {
      message: "Could not save this enquiry update.",
      detail: process.env.NODE_ENV === "production" ? undefined : detail,
    }, 503);
  } finally {
    client?.release();
  }
}

export function OPTIONS(request: NextRequest) {
  return optionsResponse(request);
}
