"use client";

import { useEffect, useState, type FormEvent } from "react";
import "./inquiries.css";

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
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<Stats>(EMPTY_STATS);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  async function loadInquiries(
    nextPage = page,
    term = search,
    status = statusFilter,
    priority = priorityFilter,
  ) {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(nextPage) });
    if (term.trim()) params.set("q", term.trim());
    if (status !== "all") params.set("status", status);
    if (priority !== "all") params.set("priority", priority);

    try {
      const response = await fetch(API_BASE + "/api/admin/inquiries?" + params.toString(), {
        credentials: "include",
        cache: "no-store",
      });
      const result = (await response.json()) as ApiResult;
      if (!response.ok) throw new Error(result.message || "Unable to load customer enquiries.");
      const rows = result.inquiries || [];
      setInquiries(rows);
      setPage(result.page || nextPage);
      setPages(result.pages || 1);
      setTotal(result.count || 0);
      setStats(result.stats || EMPTY_STATS);
      if (selected) {
        const updatedSelected = rows.find((item) => item.id === selected.id);
        if (updatedSelected) setSelected(updatedSelected);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load customer enquiries.");
    } finally {
      setLoading(false);
    }
  }

  async function loadDetail(id: string) {
    setDetailLoading(true);
    setError("");
    setMobileDetailOpen(true);
    try {
      const response = await fetch(API_BASE + "/api/admin/inquiries/" + id, {
        credentials: "include",
        cache: "no-store",
      });
      const result = (await response.json()) as ApiResult;
      if (!response.ok || !result.inquiry) throw new Error(result.message || "Unable to open this enquiry.");
      setSelected(result.inquiry);
      setActivities(result.activities || []);
      setAssignmentDraft(result.inquiry.assigned_to || "");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to open this enquiry.");
    } finally {
      setDetailLoading(false);
    }
  }

  useEffect(() => {
    if (!mobileDetailOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileDetailOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileDetailOpen]);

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
    setStatusFilter(status);
    void loadInquiries(1, search, status, priorityFilter);
  }

  function applyPriority(priority: string) {
    setPriorityFilter(priority);
    void loadInquiries(1, search, statusFilter, priority);
  }

  if (authState === "checking") {
    return <main id="main-content" className="crm-gate"><div className="crm-gate-card"><span className="crm-wordmark">AN<span>.</span></span><p>SECURE CUSTOMER WORKSPACE</p><h1>Preparing your inbox…</h1></div></main>;
  }

  if (authState === "unconfigured") {
    return (
      <main id="main-content" className="crm-gate">
        <div className="crm-gate-card">
          <span className="crm-wordmark">AN<span>.</span></span>
          <p>SECURE CUSTOMER WORKSPACE</p>
          <h1>Administrator access needs configuration.</h1>
          <span>Add ADMIN_EMAIL, ADMIN_PASSWORD and a private ADMIN_SESSION_SECRET to the backend environment, then restart the service.</span>
          <a href="/admin">Return to admin setup <b>↗</b></a>
        </div>
      </main>
    );
  }

  if (authState === "logged-out") {
    return (
      <main id="main-content" className="crm-gate">
        <div className="crm-gate-card">
          <span className="crm-wordmark">AN<span>.</span></span>
          <p>PRIVATE SALES WORKSPACE</p>
          <h1>Your customer inbox is protected.</h1>
          <span>Sign in with your AutoNation administrator account to review and manage customer enquiries.</span>
          <a href="/admin">Go to secure admin sign in <b>↗</b></a>
          <small>No enquiry information is shown until you are authenticated.</small>
        </div>
      </main>
    );
  }

  return (
    <main className="crm-shell">
      <aside className="crm-sidebar">
        <a className="crm-brand" href="/"><span>AN<span>.</span></span><small>AUTONATION RWANDA</small></a>
        <div className="crm-side-label">WORKSPACE</div>
        <a className="crm-side-link" href="/admin"><span>▦</span> Vehicle inventory <b>01</b></a>
        <a className="crm-side-link is-active" href="/admin/inquiries" aria-current="page"><span>✉</span> Customer enquiries <b>02</b></a>
        <div className="crm-sidebar-footer">
          <div className="crm-user-chip"><span>{initials(adminEmail)}</span><div><strong>Administrator</strong><small>{adminEmail}</small></div></div>
          <a href="/admin">Back to control centre <span>↗</span></a>
        </div>
      </aside>

      <section className="crm-main">
        <header className="crm-topbar">
          <div><span>CONTROL CENTRE</span><b>/</b><strong>Customer enquiries</strong></div>
          <a href="/" target="_blank" rel="noreferrer">Open website <span>↗</span></a>
        </header>

        <div id="main-content" tabIndex={-1} className="crm-content">
          <div className="crm-page-heading">
            <div>
              <span className="crm-kicker">CUSTOMER RELATIONSHIPS · RWANDA</span>
              <h1>Enquiry <em>workspace.</em></h1>
              <p>One clear view of every customer conversation, from first contact to resolution.</p>
            </div>
            <div className="crm-heading-meta"><span className="crm-live-dot" /> PRIVATE INBOX <b>·</b> LIVE DATABASE</div>
          </div>

          <section className="crm-stats-grid" aria-label="Enquiry overview">
            <article className="crm-stat-card crm-stat-new"><div className="crm-stat-top"><span>NEW ENQUIRIES</span><i>✉</i></div><strong>{stats.new.toLocaleString("en-RW")}</strong><small>Awaiting first contact</small></article>
            <article className="crm-stat-card"><div className="crm-stat-top"><span>CONTACTED</span><i>↗</i></div><strong>{stats.contacted.toLocaleString("en-RW")}</strong><small>Conversation started</small></article>
            <article className="crm-stat-card"><div className="crm-stat-top"><span>RECEIVED TODAY</span><i>◷</i></div><strong>{stats.today.toLocaleString("en-RW")}</strong><small>New customer activity</small></article>
            <article className="crm-stat-card crm-stat-urgent"><div className="crm-stat-top"><span>URGENT OPEN</span><i>!</i></div><strong>{stats.urgent.toLocaleString("en-RW")}</strong><small>High-attention leads</small></article>
          </section>

          {error && <div className="crm-error" role="alert">{error}</div>}

          <div className="crm-workspace">
            <section className="crm-inbox-panel">
              <div className="crm-panel-heading">
                <div><span className="crm-kicker">LEAD MANAGEMENT</span><h2>Customer inbox <b>{total}</b></h2></div>
                <button className="crm-refresh" type="button" onClick={() => void loadInquiries()} disabled={loading}>↻ <span>Refresh</span></button>
              </div>

              <form className="crm-search-row" onSubmit={(event) => { event.preventDefault(); void loadInquiries(1, search, statusFilter, priorityFilter); }}>
                <label className="crm-search-box"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, email, phone or message" aria-label="Search enquiries"/></label>
                <select value={priorityFilter} onChange={(event) => applyPriority(event.target.value)} aria-label="Filter by priority">
                  <option value="all">All priorities</option><option value="urgent">Urgent</option><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option>
                </select>
                <button className="crm-search-submit" type="submit">Search</button>
              </form>

              <div className="crm-filter-tabs" role="group" aria-label="Filter by enquiry status">
                {[
                  ["all", "All leads", stats.total],
                  ["new", "New", stats.new],
                  ["contacted", "Contacted", stats.contacted],
                  ["closed", "Closed", stats.closed],
                  ["spam", "Spam", stats.spam],
                ].map(([value, label, count]) => (
                  <button key={String(value)} type="button" className={statusFilter === value ? "is-active" : ""} onClick={() => applyStatus(String(value))}>
                    {label}<span>{Number(count).toLocaleString("en-RW")}</span>
                  </button>
                ))}
              </div>

              <div className="crm-list-caption"><span>RECENT CUSTOMER CONVERSATIONS</span><small>{total === 0 ? "No matching enquiries" : "Showing " + Math.min(total, (page - 1) * 25 + 1) + "–" + Math.min(total, page * 25) + " of " + total}</small></div>

              <div className="crm-lead-list">
                {loading ? (
                  <div className="crm-list-empty"><span className="crm-loader" /> Loading customer enquiries…</div>
                ) : inquiries.length === 0 ? (
                  <div className="crm-list-empty"><span>✉</span><strong>No enquiries found.</strong><small>New website submissions will appear here. Adjust your filters or search.</small></div>
                ) : inquiries.map((inquiry) => (
                  <button
                    key={inquiry.id}
                    type="button"
                    className={"crm-lead-row" + (selected?.id === inquiry.id ? " is-selected" : "")}
                    aria-pressed={selected?.id === inquiry.id}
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

              <div className="crm-pagination">
                <span>PAGE {page} OF {pages}</span>
                <div><button type="button" onClick={() => void loadInquiries(Math.max(1, page - 1))} disabled={page <= 1 || loading}>← Previous</button><button type="button" onClick={() => void loadInquiries(Math.min(pages, page + 1))} disabled={page >= pages || loading}>Next →</button></div>
              </div>
            </section>

            <aside className={"crm-detail-panel" + (mobileDetailOpen ? " is-mobile-open" : "")}>
              <div className="crm-mobile-detail-head"><button type="button" onClick={() => setMobileDetailOpen(false)}>← Back to inbox</button><span>LEAD DETAILS</span></div>
              {detailLoading ? (
                <div className="crm-detail-empty"><span className="crm-loader" /><p>Opening customer record…</p></div>
              ) : !selected ? (
                <div className="crm-detail-empty"><span className="crm-detail-empty-icon">↖</span><strong>Select a customer enquiry.</strong><p>Choose a conversation from the inbox to view contact details, update its status and add internal notes.</p></div>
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
                    <a href={"mailto:" + selected.email}><span>✉</span><small>Email customer</small></a>
                    <a href={"tel:" + selected.phone.replace(/[^+\d]/g, "")}><span>☎</span><small>Call customer</small></a>
                  </div>

                  <div className="crm-detail-section">
                    <div className="crm-detail-section-title">CONTACT INFORMATION <span>01</span></div>
                    <div className="crm-contact-line"><small>EMAIL ADDRESS</small><a href={"mailto:" + selected.email}>{selected.email}</a></div>
                    <div className="crm-contact-line"><small>PHONE NUMBER</small><a href={"tel:" + selected.phone.replace(/[^+\d]/g, "")}>{selected.phone}</a></div>
                    <div className="crm-contact-line"><small>ENQUIRY SOURCE</small><strong>{selected.source || "Website"}</strong></div>
                    <div className="crm-contact-line"><small>CONTACT PERMISSION</small><strong>{selected.consent_received ? "Granted on submission" : "Not recorded"}</strong></div>
                    <div className="crm-contact-line"><small>RECEIVED</small><strong>{dateLabel(selected.created_at)}</strong></div>
                    {selected.last_contacted_at && <div className="crm-contact-line"><small>LAST CONTACTED</small><strong>{dateLabel(selected.last_contacted_at)}</strong></div>}
                  </div>

                  <div className="crm-detail-section">
                    <div className="crm-detail-section-title">CUSTOMER MESSAGE <span>02</span></div>
                    <div className="crm-message-card">{selected.message}</div>
                  </div>

                  <div className="crm-detail-section">
                    <div className="crm-detail-section-title">WORKFLOW CONTROLS <span>03</span></div>
                    <label className="crm-control-field"><span>ENQUIRY STATUS</span><select value={selected.status} disabled={saving} onChange={(event) => void updateSelected({ status: event.target.value })}><option value="new">New</option><option value="contacted">Contacted</option><option value="closed">Closed</option><option value="spam">Spam</option></select></label>
                    <label className="crm-control-field"><span>LEAD PRIORITY</span><select value={selected.priority} disabled={saving} onChange={(event) => void updateSelected({ priority: event.target.value })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
                    <form className="crm-assign-form" onSubmit={(event) => { event.preventDefault(); void updateSelected({ assignedTo: assignmentDraft }); }}>
                      <label className="crm-control-field"><span>ASSIGNED TO</span><input value={assignmentDraft} onChange={(event) => setAssignmentDraft(event.target.value)} maxLength={160} placeholder="Add staff name or email"/></label>
                      <button type="submit" disabled={saving}>{saving ? "Saving…" : "Save assignment"} <b>↗</b></button>
                    </form>
                  </div>

                  <div className="crm-detail-section crm-notes-section">
                    <div className="crm-detail-section-title">INTERNAL NOTES <span>04</span></div>
                    <form onSubmit={handleNoteSubmit}>
                      <textarea value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} rows={3} maxLength={3000} placeholder="Add a follow-up reminder, customer preference or useful context…"/>
                      <button type="submit" disabled={saving || noteDraft.trim().length < 2}>{saving ? "Saving note…" : "Add internal note"} <b>＋</b></button>
                    </form>
                    <small>Notes are private to the admin workspace and are not sent to the customer.</small>
                  </div>

                  <div className="crm-detail-section crm-timeline-section">
                    <div className="crm-detail-section-title">ACTIVITY TIMELINE <span>05</span></div>
                    {activities.length === 0 ? <p className="crm-no-activity">No activity recorded yet.</p> : (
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

          <div className="crm-footer"><span>SECURE CUSTOMER RELATIONSHIP WORKSPACE</span><span>{stats.total.toLocaleString("en-RW")} enquiries stored in the AutoNation database</span></div>
        </div>
      </section>
    </main>
  );
}
