"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import "./inquiries.css";
import { AdminNavigation } from "../admin-navigation";
import { RecordPagination } from "../../components/record-pagination";
import { useMobileDetailDialog } from "../../lib/use-mobile-detail-dialog";

type Inquiry = {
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
  created_at: string;
  updated_at: string;
  last_contacted_at: string | null;
};

type Activity = {
  id: string;
  event_type: "created" | "note" | "status" | "priority" | "assignment";
  body: string;
  actor_email: string | null;
  created_at: string;
};

type Stats = {
  total: number;
  new: number;
  contacted: number;
  closed: number;
  spam: number;
  today: number;
  urgent: number;
};

type ApiResult = {
  message?: string;
  configured?: boolean;
  authenticated?: boolean;
  email?: string;
  inquiries?: Inquiry[];
  inquiry?: Inquiry;
  activities?: Activity[];
  count?: number;
  pages?: number;
  page?: number;
  pageSize?: number;
  stats?: Stats;
};

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\/$/, "");
const EMPTY_STATS: Stats = { total: 0, new: 0, contacted: 0, closed: 0, spam: 0, today: 0, urgent: 0 };

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase() || "AN";
}

function dateLabel(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-RW", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function shortDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  return sameDay
    ? new Intl.DateTimeFormat("en-RW", { hour: "2-digit", minute: "2-digit" }).format(date)
    : new Intl.DateTimeFormat("en-RW", { day: "2-digit", month: "short" }).format(date);
}

function statusLabel(value: string) {
  return ({ new: "New", contacted: "Contacted", closed: "Closed", spam: "Spam" } as Record<string, string>)[value] || value;
}

function priorityLabel(value: string) {
  return ({ low: "Low", normal: "Normal", high: "High", urgent: "Urgent" } as Record<string, string>)[value] || value;
}

export default function AdminInquiriesPage() {
  const [authState, setAuthState] = useState<"checking" | "logged-out" | "logged-in" | "unconfigured">("checking");
  const [adminEmail, setAdminEmail] = useState("");
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [selected, setSelected] = useState<Inquiry | null>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [assignmentDraft, setAssignmentDraft] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("newest");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<Stats>(EMPTY_STATS);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const detailPanelRef = useRef<HTMLElement | null>(null);
  const inquiryRequestRef = useRef(0);
  const detailRequestRef = useRef(0);
  const appliedInquiryFiltersRef = useRef({ search: "", status: "all", priority: "all", sort: "newest" });
  const isMobileDetailViewport = useMobileDetailDialog(
    mobileDetailOpen,
    detailPanelRef,
    () => {
      setMobileDetailOpen(false);
      setSelected(null);
      setActivities([]);
    },
  );

  async function loadInquiries(
    nextPage = page,
    term = search,
    status = statusFilter,
    priority = priorityFilter,
    sort = sortOrder,
  ) {
    const requestId = ++inquiryRequestRef.current;
    const detailRequestId = ++detailRequestRef.current;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(nextPage), sort });
    if (term.trim()) params.set("q", term.trim());
    if (status !== "all") params.set("status", status);
    if (priority !== "all") params.set("priority", priority);

    try {
      const response = await fetch(API_BASE + "/api/admin/inquiries?" + params.toString(), {
        credentials: "include",
        cache: "no-store",
      });
      const result = (await response.json()) as ApiResult;
      if (requestId !== inquiryRequestRef.current) return;
      if (!response.ok) throw new Error(result.message || "Unable to load customer enquiries.");
      const rows = result.inquiries || [];
      setInquiries(rows);
      setPage(result.page || nextPage);
      setPages(result.pages || 1);
      setTotal(result.count || 0);
      setStats(result.stats || EMPTY_STATS);
      if (selected && detailRequestRef.current === detailRequestId) {
        const updatedSelected = rows.find((item) => item.id === selected.id);
        if (updatedSelected) {
          setSelected(updatedSelected);
        } else {
          setSelected(null);
          setActivities([]);
          setMobileDetailOpen(false);
        }
      }
    } catch (caught) {
      if (requestId === inquiryRequestRef.current) {
        setError(caught instanceof Error ? caught.message : "Unable to load customer enquiries.");
      }
    } finally {
      if (requestId === inquiryRequestRef.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (authState !== "logged-in") return;
    const previous = appliedInquiryFiltersRef.current;
    if (previous.search === search && previous.status === statusFilter && previous.priority === priorityFilter && previous.sort === sortOrder) return;
    appliedInquiryFiltersRef.current = { search, status: statusFilter, priority: priorityFilter, sort: sortOrder };
    const timeout = window.setTimeout(() => {
      void loadInquiries(1, search, statusFilter, priorityFilter, sortOrder);
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [search, statusFilter, priorityFilter, sortOrder, authState]);

  async function loadDetail(id: string) {
    const requestId = ++detailRequestRef.current;
    setDetailLoading(true);
    setError("");
    setMobileDetailOpen(true);
    try {
      const response = await fetch(API_BASE + "/api/admin/inquiries/" + id, {
        credentials: "include",
        cache: "no-store",
      });
      const result = (await response.json()) as ApiResult;
      if (requestId !== detailRequestRef.current) return;
      if (!response.ok || !result.inquiry) throw new Error(result.message || "Unable to open this enquiry.");
      setSelected(result.inquiry);
      setActivities(result.activities || []);
      setAssignmentDraft(result.inquiry.assigned_to || "");
    } catch (caught) {
      if (requestId === detailRequestRef.current) {
        setError(caught instanceof Error ? caught.message : "Unable to open this enquiry.");
      }
    } finally {
      if (requestId === detailRequestRef.current) setDetailLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch(API_BASE + "/api/admin/auth/session", {
      credentials: "include",
      cache: "no-store",
    }).then(async (response) => {
      const result = (await response.json()) as ApiResult;
      if (!active) return;
      if (result.configured === false) {
        setAuthState("unconfigured");
      } else if (response.ok && result.authenticated) {
        setAdminEmail(result.email || "");
        setAuthState("logged-in");
        void loadInquiries(1, "", "all", "all");
      } else {
        setAuthState("logged-out");
      }
    }).catch(() => {
      if (active) setAuthState("logged-out");
    });
    return () => { active = false; };
  }, []);

  async function updateSelected(patch: Record<string, string>) {
    if (!selected) return false;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(API_BASE + "/api/admin/inquiries/" + selected.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(patch),
      });
      const result = (await response.json()) as ApiResult;
      if (!response.ok || !result.inquiry) throw new Error(result.message || "Could not save the enquiry.");
      setSelected(result.inquiry);
      setActivities(result.activities || []);
      setAssignmentDraft(result.inquiry.assigned_to || "");
      setInquiries((current) => current.map((item) => item.id === result.inquiry?.id ? result.inquiry as Inquiry : item));
      await loadInquiries(page, search, statusFilter, priorityFilter);
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the enquiry.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleNoteSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (noteDraft.trim().length < 2) return;
    const saved = await updateSelected({ note: noteDraft.trim() });
    if (saved) setNoteDraft("");
  }

  function applyStatus(status: string) {
    if (status === statusFilter) return;
    inquiryRequestRef.current += 1;
    setPage(1);
    setLoading(true);
    setStatusFilter(status);
  }

  function applyPriority(priority: string) {
    if (priority === priorityFilter) return;
    inquiryRequestRef.current += 1;
    setPage(1);
    setLoading(true);
    setPriorityFilter(priority);
  }

  async function handleLogout() {
    inquiryRequestRef.current += 1;
    detailRequestRef.current += 1;
    await fetch(API_BASE + "/api/admin/auth/logout", { method: "POST", credentials: "include" }).catch(() => undefined);
    setAuthState("logged-out");
    setInquiries([]);
    setSelected(null);
    setActivities([]);
  }

  if (authState === "checking") {
    return <main id="main-content" className="crm-gate" tabIndex={-1}><div className="crm-gate-card"><span className="crm-wordmark">AN<span>.</span></span><h1>Loading inbox…</h1></div></main>;
  }

  if (authState === "unconfigured") {
    return (
      <main id="main-content" className="crm-gate" tabIndex={-1}>
        <div className="crm-gate-card">
          <span className="crm-wordmark">AN<span>.</span></span>
          <h1>Admin access not configured.</h1>
          <span>Set ADMIN_EMAIL, ADMIN_PASSWORD and ADMIN_SESSION_SECRET in the backend environment.</span>
          <a href="/admin">Return to admin setup <b>↗</b></a>
        </div>
      </main>
    );
  }

  if (authState === "logged-out") {
    return (
      <main id="main-content" className="crm-gate" tabIndex={-1}>
        <div className="crm-gate-card">
          <span className="crm-wordmark">AN<span>.</span></span>
          <h1>Sign in to view enquiries.</h1>
          <a href="/admin">Go to secure admin sign in <b>↗</b></a>
        </div>
      </main>
    );
  }

  return (
    <>
    <main id="main-content" className="crm-shell" tabIndex={-1}>
      <AdminNavigation active="inquiries" adminEmail={adminEmail} onSignOut={handleLogout} disabled={mobileDetailOpen}/>

      <section className="crm-main">
        <header className="crm-topbar">
          <a href="/" target="_blank" rel="noreferrer">Open website <span>↗</span></a>
        </header>

        <div id="main-content" tabIndex={-1} className="crm-content">
          <div className="crm-page-heading">
            <h1>Customer enquiries</h1>
          </div>

          <section className="crm-stats-grid" aria-label="Enquiry overview">
            <article className="crm-stat-card crm-stat-new"><div className="crm-stat-top"><span>NEW ENQUIRIES</span><i>✉</i></div><strong>{stats.new.toLocaleString("en-RW")}</strong></article>
            <article className="crm-stat-card"><div className="crm-stat-top"><span>CONTACTED</span><i>↗</i></div><strong>{stats.contacted.toLocaleString("en-RW")}</strong></article>
            <article className="crm-stat-card"><div className="crm-stat-top"><span>RECEIVED TODAY</span><i>◷</i></div><strong>{stats.today.toLocaleString("en-RW")}</strong></article>
            <article className="crm-stat-card crm-stat-urgent"><div className="crm-stat-top"><span>URGENT OPEN</span><i>!</i></div><strong>{stats.urgent.toLocaleString("en-RW")}</strong></article>
          </section>

          {error && <div className="crm-error" role="alert">{error}</div>}

          <div className="crm-workspace">
            <section className="crm-inbox-panel">
              <div className="crm-panel-heading">
                <div><h2>Inbox <b>{total}</b></h2></div>
                <button className="crm-refresh" type="button" onClick={() => void loadInquiries()} disabled={loading}>↻ <span>Refresh</span></button>
              </div>

              <div className="crm-search-row">
                <label className="crm-search-box"><span>⌕</span><input type="search" value={search} onChange={(event) => { inquiryRequestRef.current += 1; setPage(1); setLoading(true); setSearch(event.target.value); }} placeholder="Search name, email, phone or message" aria-label="Search customer enquiries" autoComplete="off"/></label>
                <select value={priorityFilter} onChange={(event) => applyPriority(event.target.value)} aria-label="Filter by priority">
                  <option value="all">All priorities</option><option value="urgent">Urgent</option><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option>
                </select>
                <select value={sortOrder} onChange={(event) => { inquiryRequestRef.current += 1; setPage(1); setLoading(true); setSortOrder(event.target.value); }} aria-label="Sort customer enquiries">
                  <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="updated">Recently updated</option><option value="priority">Highest priority</option>
                </select>
              </div>

              <div className="crm-filter-tabs" role="group" aria-label="Filter by enquiry status">
                {[
                  ["all", "All leads", stats.total],
                  ["new", "New", stats.new],
                  ["contacted", "Contacted", stats.contacted],
                  ["closed", "Closed", stats.closed],
                  ["spam", "Spam", stats.spam],
                ].map(([value, label, count]) => (
                  <button key={String(value)} type="button" className={statusFilter === value ? "is-active" : ""} aria-pressed={statusFilter === value} onClick={() => applyStatus(String(value))}>
                    {label}<span>{Number(count).toLocaleString("en-RW")}</span>
                  </button>
                ))}
              </div>

              <div className="crm-list-caption"><small>{total === 0 ? "No enquiries" : Math.min(total, (page - 1) * 25 + 1) + "–" + Math.min(total, page * 25) + " of " + total}</small></div>

              <div className="crm-lead-list">
                {loading ? (
                  <div className="crm-list-empty"><span className="crm-loader" /> Loading customer enquiries…</div>
                ) : inquiries.length === 0 ? (
                  <div className="crm-list-empty"><span>✉</span><strong>No enquiries found.</strong></div>
                ) : inquiries.map((inquiry) => (
                  <button
                    key={inquiry.id}
                    type="button"
                    className={"crm-lead-row" + (selected?.id === inquiry.id ? " is-selected" : "")}
                    aria-pressed={selected?.id === inquiry.id}
                    disabled={saving}
                    onClick={() => void loadDetail(inquiry.id)}
                  >
                    <span className="crm-avatar">{initials(inquiry.full_name)}</span>
                    <span className="crm-lead-main">
                      <span className="crm-lead-name">{inquiry.full_name}<small>{shortDate(inquiry.created_at)}</small></span>
                      <span className="crm-lead-interest">{inquiry.interest}</span>
                      <span className="crm-lead-preview">{inquiry.message}</span>
                      <span className="crm-lead-tags"><i className={"crm-status crm-status-" + inquiry.status}>{statusLabel(inquiry.status)}</i><i className={"crm-priority crm-priority-" + inquiry.priority}>{priorityLabel(inquiry.priority)}</i></span>
                    </span>
                    <span className="crm-lead-arrow">↗</span>
                  </button>
                ))}
              </div>

              <RecordPagination
                currentPage={page}
                totalPages={pages}
                totalRecords={total}
                pageSize={25}
                itemLabel="enquiries"
                isLoading={loading}
                ariaLabel="Customer enquiry pagination"
                onPageChange={(nextPage) => void loadInquiries(nextPage, search, statusFilter, priorityFilter, sortOrder)}
              />
            </section>

            <aside
              ref={detailPanelRef}
              className={"crm-detail-panel" + (mobileDetailOpen ? " is-mobile-open" : "")}
              role={isMobileDetailViewport && mobileDetailOpen ? "dialog" : undefined}
              aria-modal={isMobileDetailViewport && mobileDetailOpen ? true : undefined}
              aria-label="Customer enquiry details"
              tabIndex={isMobileDetailViewport && mobileDetailOpen ? -1 : undefined}
            >
              <div className="crm-mobile-detail-head"><button type="button" onClick={() => setMobileDetailOpen(false)}>← Back to inbox</button><span>LEAD DETAILS</span></div>
              {detailLoading ? (
                <div className="crm-detail-empty"><span className="crm-loader" /><p>Opening customer record…</p></div>
              ) : !selected ? (
                <div className="crm-detail-empty"><span className="crm-detail-empty-icon">↖</span><strong>Select an enquiry.</strong><p>View customer details and manage the conversation.</p></div>
              ) : (
                <>
                  <div className="crm-detail-heading">
                    <div><span className="crm-kicker">CUSTOMER PROFILE</span><span className="crm-detail-reference">REF · {selected.id.slice(0, 8).toUpperCase()}</span></div>
                    <span className={"crm-priority crm-priority-" + selected.priority}>{priorityLabel(selected.priority)} priority</span>
                  </div>
                  <div className="crm-customer-identity">
                    <span className="crm-customer-avatar">{initials(selected.full_name)}</span>
                    <h2>{selected.full_name}</h2>
                    <p>{selected.interest}</p>
                    <span className={"crm-status crm-status-" + selected.status}>{statusLabel(selected.status)}</span>
                  </div>

                  <div className="crm-contact-actions">
                    <a href={"mailto:" + selected.email}><span>✉</span><small>Email</small></a>
                    <a href={"tel:" + selected.phone.replace(/[^+\d]/g, "")}><span>☎</span><small>Call</small></a>
                  </div>

                  <div className="crm-detail-section">
                    <div className="crm-detail-section-title">CONTACT INFORMATION</div>
                    <div className="crm-contact-line"><small>EMAIL ADDRESS</small><a href={"mailto:" + selected.email}>{selected.email}</a></div>
                    <div className="crm-contact-line"><small>PHONE NUMBER</small><a href={"tel:" + selected.phone.replace(/[^+\d]/g, "")}>{selected.phone}</a></div>
                    <div className="crm-contact-line"><small>ENQUIRY SOURCE</small><strong>{selected.source || "Website"}</strong></div>
                    <div className="crm-contact-line"><small>CONTACT PERMISSION</small><strong>{selected.consent_received ? "Granted on submission" : "Not recorded"}</strong></div>
                    <div className="crm-contact-line"><small>RECEIVED</small><strong>{dateLabel(selected.created_at)}</strong></div>
                    {selected.last_contacted_at && <div className="crm-contact-line"><small>LAST CONTACTED</small><strong>{dateLabel(selected.last_contacted_at)}</strong></div>}
                  </div>

                  <div className="crm-detail-section">
                    <div className="crm-detail-section-title">CUSTOMER MESSAGE</div>
                    <div className="crm-message-card">{selected.message}</div>
                  </div>

                  <div className="crm-detail-section">
                    <div className="crm-detail-section-title">WORKFLOW CONTROLS</div>
                    <label className="crm-control-field"><span>ENQUIRY STATUS</span><select value={selected.status} disabled={saving} onChange={(event) => void updateSelected({ status: event.target.value })}><option value="new">New</option><option value="contacted">Contacted</option><option value="closed">Closed</option><option value="spam">Spam</option></select></label>
                    <label className="crm-control-field"><span>LEAD PRIORITY</span><select value={selected.priority} disabled={saving} onChange={(event) => void updateSelected({ priority: event.target.value })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
                    <form className="crm-assign-form" onSubmit={(event) => { event.preventDefault(); void updateSelected({ assignedTo: assignmentDraft }); }}>
                      <label className="crm-control-field"><span>ASSIGNED TO</span><input value={assignmentDraft} onChange={(event) => setAssignmentDraft(event.target.value)} maxLength={160} placeholder="Add staff name or email"/></label>
                      <button type="submit" disabled={saving}>{saving ? "Saving…" : "Save assignment"} <b>↗</b></button>
                    </form>
                  </div>

                  <div className="crm-detail-section crm-notes-section">
                    <div className="crm-detail-section-title">INTERNAL NOTES</div>
                    <form onSubmit={handleNoteSubmit}>
                      <textarea value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} rows={3} maxLength={3000} placeholder="Add a follow-up reminder, customer preference or useful context…"/>
                      <button type="submit" disabled={saving || noteDraft.trim().length < 2}>{saving ? "Saving note…" : "Add internal note"} <b>＋</b></button>
                    </form>
                    <small>Notes are private to the admin workspace and are not sent to the customer.</small>
                  </div>

                  <div className="crm-detail-section crm-timeline-section">
                    <div className="crm-detail-section-title">ACTIVITY TIMELINE</div>
                    {activities.length === 0 ? <p className="crm-no-activity">No activity yet.</p> : (
                      <div className="crm-timeline">
                        {activities.map((activity) => (
                          <article key={activity.id} className={"crm-timeline-item crm-event-" + activity.event_type}>
                            <span className="crm-timeline-marker">{activity.event_type === "note" ? "✎" : activity.event_type === "created" ? "＋" : "↗"}</span>
                            <div><p>{activity.body}</p><small>{dateLabel(activity.created_at)}{activity.actor_email ? " · " + activity.actor_email : " · SYSTEM"}</small></div>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </aside>
          </div>

        </div>
      </section>
    </main>
    </>
  );
}
