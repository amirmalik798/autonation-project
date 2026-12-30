"use client";

import { useEffect, useRef, useState } from "react";
import "../inquiries/inquiries.css";
import "./sales.css";

type SaleRecord = {
  vehicle_id: string;
  buyer_name: string;
  buyer_phone: string;
  buyer_email: string | null;
  sale_price_amount: string;
  sale_price_currency: string;
  sale_date: string;
  created_at: string;
  has_sale_agreement: boolean;
  slug: string;
  make: string;
  model: string;
  trim: string | null;
  model_year: number;
  vehicle_identifier: string | null;
  vehicle_status: string;
  image_url: string;
  listing_price_amount: string | null;
  listing_price_currency: string;
};

type SalesStats = {
  total: number;
  this_month: number;
  today: number;
  agreements_on_file: number;
};

type RevenueTotal = {
  currency: string;
  amount: string;
};

type ApiResult = {
  message?: string;
  configured?: boolean;
  authenticated?: boolean;
  email?: string;
  sales?: SaleRecord[];
  count?: number;
  page?: number;
  pages?: number;
  stats?: SalesStats;
  revenueByCurrency?: RevenueTotal[];
};

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\\/$/, "");
const EMPTY_STATS: SalesStats = { total: 0, this_month: 0, today: 0, agreements_on_file: 0 };

function initials(name: string) {
  return name.trim().split(/\\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase() || "AN";
}

function vehicleName(sale: SaleRecord) {
  return [sale.model_year, sale.make, sale.model, sale.trim].filter(Boolean).join(" ");
}

function formatMoney(amount: string | number | null | undefined, currency: string) {
  const value = Number(amount);
  if (amount == null || amount === "" || !Number.isFinite(value)) return "—";
  return currency + " " + new Intl.NumberFormat("en-RW", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

function dateLabel(value: string | null | undefined) {
  if (!value) return "—";
  const dateValue = /^\\d{4}-\\d{2}-\\d{2}$/.test(value) ? value + "T00:00:00" : value;
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-RW", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function vehicleStatusLabel(value: string) {
  return ({
    available: "Available",
    reserved: "Reserved",
    sold: "Sold",
    hidden: "Hidden",
  } as Record<string, string>)[value] || value;
}

export default function AdminSalesPage() {
  const [authState, setAuthState] = useState<"checking" | "logged-out" | "logged-in" | "unconfigured">("checking");
  const [adminEmail, setAdminEmail] = useState("");
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [selected, setSelected] = useState<SaleRecord | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<SalesStats>(EMPTY_STATS);
  const [revenueByCurrency, setRevenueByCurrency] = useState<RevenueTotal[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const salesRequestRef = useRef(0);
  const appliedSearchRef = useRef("");

  async function loadSales(nextPage = page, term = search) {
    const requestId = ++salesRequestRef.current;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(nextPage) });
    if (term.trim()) params.set("q", term.trim());

    try {
      const response = await fetch(API_BASE + "/api/admin/sales?" + params.toString(), {
        credentials: "include",
        cache: "no-store",
      });
      const result = (await response.json()) as ApiResult;
      if (requestId !== salesRequestRef.current) return;
      if (!response.ok) throw new Error(result.message || "Unable to load sales records.");

      const rows = result.sales || [];
      setSales(rows);
      setPage(result.page || nextPage);
      setPages(result.pages || 1);
      setTotal(result.count || 0);
      setStats(result.stats || EMPTY_STATS);
      setRevenueByCurrency(result.revenueByCurrency || []);

      if (selected) {
        const updatedSelected = rows.find((item) => item.vehicle_id === selected.vehicle_id);
        if (updatedSelected) {
          setSelected(updatedSelected);
        } else {
          setSelected(null);
          setMobileDetailOpen(false);
        }
      }
    } catch (caught) {
      if (requestId === salesRequestRef.current) {
        setError(caught instanceof Error ? caught.message : "Unable to load sales records.");
      }
    } finally {
      if (requestId === salesRequestRef.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (authState !== "logged-in") return;
    if (appliedSearchRef.current === search) return;
    appliedSearchRef.current = search;
    const timeout = window.setTimeout(() => {
      void loadSales(1, search);
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [search, authState]);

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
        void loadSales(1, "");
      } else {
        setAuthState("logged-out");
      }
    }).catch(() => {
      if (active) setAuthState("logged-out");
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!mobileDetailOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileDetailOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileDetailOpen]);

  function openSale(sale: SaleRecord) {
    setSelected(sale);
    setMobileDetailOpen(true);
  }

  if (authState === "checking") {
    return <main id="main-content" className="crm-gate"><div className="crm-gate-card"><span className="crm-wordmark">AN<span>.</span></span><h1>Loading sales records…</h1></div></main>;
  }

  if (authState === "unconfigured") {
    return (
      <main id="main-content" className="crm-gate">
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
      <main id="main-content" className="crm-gate">
        <div className="crm-gate-card">
          <span className="crm-wordmark">AN<span>.</span></span>
          <h1>Sign in to view sales records.</h1>
          <a href="/admin">Go to secure admin sign in <b>↗</b></a>
        </div>
      </main>
    );
  }

  return (
    <main className="crm-shell sales-shell">
      <aside className="crm-sidebar">
        <a className="crm-brand" href="/"><span>AN<span>.</span></span><small>AUTONATION RWANDA</small></a>
        <a className="crm-side-link" href="/admin"><span>▦</span> Vehicle inventory</a>
        <a className="crm-side-link" href="/admin/inquiries"><span>✉</span> Customer enquiries</a>
        <a className="crm-side-link is-active" href="/admin/sales" aria-current="page"><span>▤</span> Sales records</a>
        <div className="crm-sidebar-footer">
          <div className="crm-user-chip"><span>{initials(adminEmail)}</span><div><strong>Administrator</strong><small>{adminEmail}</small></div></div>
          <a href="/admin">Back to control centre <span>↗</span></a>
        </div>
      </aside>

      <section className="crm-main">
        <header className="crm-topbar">
          <a href="/" target="_blank" rel="noreferrer">Open website <span>↗</span></a>
        </header>

        <div id="main-content" tabIndex={-1} className="crm-content">
          <div className="crm-page-heading sales-page-heading">
            <div>
              <h1>Sales records</h1>
              <p>Completed vehicle sales, buyer details and transaction documents.</p>
            </div>
            <span className="sales-heading-meta"><i /> PRIVATE ADMIN RECORDS</span>
          </div>

          <section className="crm-stats-grid" aria-label="Sales overview">
            <article className="crm-stat-card crm-stat-new">
              <div className="crm-stat-top"><span>TOTAL SALES</span><i>▤</i></div>
              <strong>{stats.total.toLocaleString("en-RW")}</strong>
              <small>Completed transactions on file</small>
            </article>
            <article className="crm-stat-card">
              <div className="crm-stat-top"><span>THIS MONTH</span><i>◷</i></div>
              <strong>{stats.this_month.toLocaleString("en-RW")}</strong>
              <small>Sale dates in the current month</small>
            </article>
            <article className="crm-stat-card">
              <div className="crm-stat-top"><span>SOLD TODAY</span><i>✓</i></div>
              <strong>{stats.today.toLocaleString("en-RW")}</strong>
              <small>Transactions dated today</small>
            </article>
            <article className="crm-stat-card sales-revenue-stat">
              <div className="crm-stat-top"><span>RECORDED REVENUE</span><i>RWF</i></div>
              <strong>{revenueByCurrency.length === 1 ? formatMoney(revenueByCurrency[0].amount, revenueByCurrency[0].currency) : revenueByCurrency.length > 1 ? revenueByCurrency.length + " currencies" : "—"}</strong>
              <small>{revenueByCurrency.length ? revenueByCurrency.map((item) => formatMoney(item.amount, item.currency)).join(" · ") : "No sales have been recorded"}</small>
            </article>
          </section>

          {error && <div className="crm-error" role="alert">{error}</div>}

          <div className="crm-workspace sales-workspace">
            <section className="crm-inbox-panel sales-inbox-panel">
              <div className="crm-panel-heading">
                <div><h2>Sales ledger <b>{total.toLocaleString("en-RW")}</b></h2></div>
                <button className="crm-refresh" type="button" onClick={() => void loadSales()} disabled={loading}>↻ <span>Refresh</span></button>
              </div>

              <div className="crm-search-row sales-search-row">
                <label className="crm-search-box"><span>⌕</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search buyer, contact, vehicle or plate" aria-label="Search sales records" autoComplete="off"/><small className="crm-live-search-hint">LIVE</small></label>
              </div>

              <div className="crm-list-caption"><small>{total === 0 ? "No sales records" : "Showing " + Math.min(total, (page - 1) * 25 + 1) + "–" + Math.min(total, page * 25) + " of " + total + " records"}</small><small>{stats.agreements_on_file.toLocaleString("en-RW")} agreements on file</small></div>

              <div className="sales-record-list">
                {loading ? (
                  <div className="crm-list-empty"><span className="crm-loader" /> Loading sales records…</div>
                ) : sales.length === 0 ? (
                  <div className="crm-list-empty"><span>▤</span><strong>No sales records found.</strong><small>Sales appear here after a vehicle is marked Sold and its transaction details are saved.</small></div>
                ) : sales.map((sale) => (
                  <button
                    key={sale.vehicle_id}
                    type="button"
                    className={"sales-record-row" + (selected?.vehicle_id === sale.vehicle_id ? " is-selected" : "")}
                    aria-pressed={selected?.vehicle_id === sale.vehicle_id}
                    onClick={() => openSale(sale)}
                  >
                    <span className="sales-row-photo">
                      {sale.image_url ? <img src={sale.image_url.startsWith("http://") || sale.image_url.startsWith("https://") ? sale.image_url : API_BASE + sale.image_url} alt={vehicleName(sale)} /> : <span>AN.</span>}
                    </span>
                    <span className="sales-row-main">
                      <span className="sales-row-title">{sale.buyer_name}<small>{dateLabel(sale.sale_date)}</small></span>
                      <span className="sales-row-vehicle">{vehicleName(sale)}</span>
                      <span className="sales-row-contact">{sale.buyer_phone}{sale.buyer_email ? " · " + sale.buyer_email : ""}</span>
                      <span className="sales-row-tags"><i>COMPLETED SALE</i>{sale.has_sale_agreement && <i className="has-agreement">AGREEMENT ON FILE</i>}</span>
                    </span>
                    <span className="sales-row-amount">{formatMoney(sale.sale_price_amount, sale.sale_price_currency)}</span>
                    <span className="sales-row-arrow">↗</span>
                  </button>
                ))}
              </div>

              <div className="crm-pagination">
                <span>PAGE {page} OF {pages}</span>
                <div>
                  <button type="button" onClick={() => void loadSales(Math.max(1, page - 1))} disabled={page <= 1 || loading}>← Previous</button>
                  <button type="button" onClick={() => void loadSales(Math.min(pages, page + 1))} disabled={page >= pages || loading}>Next →</button>
                </div>
              </div>
            </section>

            <aside className={"crm-detail-panel sales-detail-panel" + (mobileDetailOpen ? " is-mobile-open" : "")}>
              <div className="crm-mobile-detail-head"><button type="button" onClick={() => setMobileDetailOpen(false)}>← Back to sales</button><span>SALE DETAILS</span></div>
              {!selected ? (
                <div className="crm-detail-empty">
                  <span className="crm-detail-empty-icon">↖</span>
                  <strong>Select a sales record.</strong>
                  <p>Review the buyer, vehicle, final transaction amount and agreement document.</p>
                </div>
              ) : (
                <>
                  <div className="crm-detail-heading">
                    <div><span className="crm-kicker">COMPLETED TRANSACTION</span><span className="crm-detail-reference">SALE · {selected.vehicle_id.slice(0, 8).toUpperCase()}</span></div>
                    <span className="sales-complete-badge">COMPLETED</span>
                  </div>

                  <div className="crm-customer-identity sales-buyer-identity">
                    <span className="crm-customer-avatar">{initials(selected.buyer_name)}</span>
                    <h2>{selected.buyer_name}</h2>
                    <p>{vehicleName(selected)}</p>
                    <strong className="sales-detail-price">{formatMoney(selected.sale_price_amount, selected.sale_price_currency)}</strong>
                    <small className="sales-detail-date">Sale date · {dateLabel(selected.sale_date)}</small>
                  </div>

                  <div className="crm-detail-section">
                    <div className="crm-detail-section-title">BUYER INFORMATION</div>
                    <div className="crm-contact-line"><small>BUYER NAME</small><strong>{selected.buyer_name}</strong></div>
                    <div className="crm-contact-line"><small>CONTACT NUMBER</small><a href={"tel:" + selected.buyer_phone.replace(/[^+\\d]/g, "")}>{selected.buyer_phone}</a></div>
                    <div className="crm-contact-line"><small>EMAIL ADDRESS</small>{selected.buyer_email ? <a href={"mailto:" + selected.buyer_email}>{selected.buyer_email}</a> : <strong>Not provided</strong>}</div>
                  </div>

                  <div className="crm-detail-section">
                    <div className="crm-detail-section-title">TRANSACTION DETAILS</div>
                    <div className="crm-contact-line"><small>FINAL SALE PRICE</small><strong className="sales-final-price">{formatMoney(selected.sale_price_amount, selected.sale_price_currency)}</strong></div>
                    <div className="crm-contact-line"><small>DATE OF SALE</small><strong>{dateLabel(selected.sale_date)}</strong></div>
                    <div className="crm-contact-line"><small>RECORD CREATED</small><strong>{dateLabel(selected.created_at)}</strong></div>
                    <div className="crm-contact-line"><small>SALE AGREEMENT</small>{selected.has_sale_agreement ? <a href={API_BASE + "/api/admin/vehicles/" + selected.vehicle_id + "/sale-agreement"} target="_blank" rel="noreferrer">Open private agreement ↗</a> : <strong>Not available</strong>}</div>
                  </div>

                  <div className="crm-detail-section">
                    <div className="crm-detail-section-title">VEHICLE INFORMATION</div>
                    <div className="sales-detail-vehicle">
                      {selected.image_url && <img src={selected.image_url.startsWith("http://") || selected.image_url.startsWith("https://") ? selected.image_url : API_BASE + selected.image_url} alt={vehicleName(selected)} />}
                      <div><strong>{vehicleName(selected)}</strong><small>{selected.trim || "Standard specification"}</small></div>
                    </div>
                    <div className="crm-contact-line"><small>IT # / NUMBER PLATE</small><strong>{selected.vehicle_identifier || "Not recorded"}</strong></div>
                    <div className="crm-contact-line"><small>CURRENT INVENTORY STATUS</small><strong>{vehicleStatusLabel(selected.vehicle_status)}</strong></div>
                    <div className="crm-contact-line"><small>CURRENT LISTING PRICE</small><strong>{selected.listing_price_amount == null ? "Price on request" : formatMoney(selected.listing_price_amount, selected.listing_price_currency)}</strong></div>
                    <a className="sales-vehicle-link" href={"/vehicles/" + selected.slug} target="_blank" rel="noreferrer">View public vehicle page ↗</a>
                    <small className="sales-status-note">The current inventory status may differ from the status at the time this sale was recorded.</small>
                  </div>
                </>
              )}
            </aside>
          </div>

          <footer className="sales-page-footer"><span>PRIVATE SALES LEDGER</span><span>Buyer and transaction details are visible only to authenticated administrators.</span></footer>
        </div>
      </section>
    </main>
  );
}
