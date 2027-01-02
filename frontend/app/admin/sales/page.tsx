"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import "../inquiries/inquiries.css";
import "./sales.css";
import { AdminNavigation } from "../admin-navigation";
import { RecordPagination } from "../../components/record-pagination";
import { useMobileDetailDialog } from "../../lib/use-mobile-detail-dialog";
import { amountToWords } from "../../lib/money-words";
import { vehicleMediaUrl } from "../../lib/media";

type SaleRecord = {
  vehicle_id: string;
  buyer_name: string;
  buyer_phone: string;
  buyer_email: string | null;
  sale_price_amount: string;
  sale_price_words: string | null;
  sale_price_currency: string;
  sale_date: string;
  payment_mode: "paid_in_full" | "installments";
  down_payment_amount: string;
  created_at: string;
  has_sale_agreement: boolean;
  slug: string;
  make: string;
  model: string;
  trim: string | null;
  model_year: number;
  vehicle_identifier: string | null;
  chassis_number: string | null;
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

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\/$/, "");
const EMPTY_STATS: SalesStats = { total: 0, this_month: 0, today: 0, agreements_on_file: 0 };

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase() || "AN";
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
  const dateValue = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value + "T00:00:00" : value;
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
  const [sortOrder, setSortOrder] = useState("newest_sale");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [appliedDateFrom, setAppliedDateFrom] = useState("");
  const [appliedDateTo, setAppliedDateTo] = useState("");
  const [dateFilterError, setDateFilterError] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<SalesStats>(EMPTY_STATS);
  const [revenueByCurrency, setRevenueByCurrency] = useState<RevenueTotal[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const detailPanelRef = useRef<HTMLElement | null>(null);
  const salesRequestRef = useRef(0);
  const selectionVersionRef = useRef(0);
  const appliedFiltersRef = useRef({ search: "", dateFrom: "", dateTo: "", sort: "newest_sale" });
  const isMobileDetailViewport = useMobileDetailDialog(
    mobileDetailOpen,
    detailPanelRef,
    () => {
      setMobileDetailOpen(false);
      setSelected(null);
    },
  );

  async function loadSales(
    nextPage = page,
    term = search,
    fromDate = appliedDateFrom,
    toDate = appliedDateTo,
    sort = sortOrder,
  ) {
    const requestId = ++salesRequestRef.current;
    const selectionVersion = selectionVersionRef.current;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(nextPage), sort });
    if (term.trim()) params.set("q", term.trim());
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);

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

      if (selected && selectionVersionRef.current === selectionVersion) {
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
    const previous = appliedFiltersRef.current;
    if (
      previous.search === search &&
      previous.dateFrom === appliedDateFrom &&
      previous.dateTo === appliedDateTo &&
      previous.sort === sortOrder
    ) return;

    appliedFiltersRef.current = {
      search,
      dateFrom: appliedDateFrom,
      dateTo: appliedDateTo,
      sort: sortOrder,
    };
    const timeout = window.setTimeout(() => {
      void loadSales(1, search, appliedDateFrom, appliedDateTo, sortOrder);
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [search, appliedDateFrom, appliedDateTo, sortOrder, authState]);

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
        void loadSales(1, "", "", "");
      } else {
        setAuthState("logged-out");
      }
    }).catch(() => {
      if (active) setAuthState("logged-out");
    });
    return () => { active = false; };
  }, []);

  function openSale(sale: SaleRecord) {
    selectionVersionRef.current += 1;
    setSelected(sale);
    setMobileDetailOpen(true);
  }

  function applyDateFilter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (dateFrom && dateTo && dateFrom > dateTo) {
      setDateFilterError("The start date must be on or before the end date.");
      return;
    }
    setDateFilterError("");
    if (dateFrom === appliedDateFrom && dateTo === appliedDateTo) {
      void loadSales(1, search, appliedDateFrom, appliedDateTo, sortOrder);
      return;
    }
    salesRequestRef.current += 1;
    setPage(1);
    setLoading(true);
    setAppliedDateFrom(dateFrom);
    setAppliedDateTo(dateTo);
  }

  function clearDateFilter() {
    setDateFrom("");
    setDateTo("");
    setDateFilterError("");
    if (appliedDateFrom || appliedDateTo) {
      salesRequestRef.current += 1;
      setPage(1);
      setLoading(true);
    }
    setAppliedDateFrom("");
    setAppliedDateTo("");
  }

  async function handleLogout() {
    salesRequestRef.current += 1;
    selectionVersionRef.current += 1;
    await fetch(API_BASE + "/api/admin/auth/logout", { method: "POST", credentials: "include" }).catch(() => undefined);
    setAuthState("logged-out");
    setSales([]);
    setSelected(null);
  }

  if (authState === "checking") {
    return <main id="main-content" className="crm-gate" tabIndex={-1}><div className="crm-gate-card"><span className="crm-wordmark">AN<span>.</span></span><h1>Loading sales records…</h1></div></main>;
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
          <h1>Sign in to view sales records.</h1>
          <a href="/admin">Go to secure admin sign in <b>↗</b></a>
        </div>
      </main>
    );
  }

  return (
    <>
    <main id="main-content" className="crm-shell sales-shell" tabIndex={-1}>
      <AdminNavigation active="sales" adminEmail={adminEmail} onSignOut={handleLogout} disabled={mobileDetailOpen}/>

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
              <div className="crm-stat-top"><span>{appliedDateFrom || appliedDateTo ? "SALES IN DATE RANGE" : "TOTAL SALES"}</span><i>▤</i></div>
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
              <div className="crm-stat-top"><span>{appliedDateFrom || appliedDateTo ? "AGREED VALUE IN RANGE" : "AGREED SALES VALUE"}</span><i>RWF</i></div>
              <strong>{revenueByCurrency.length === 1 ? formatMoney(revenueByCurrency[0].amount, revenueByCurrency[0].currency) : revenueByCurrency.length > 1 ? revenueByCurrency.length + " currencies" : "—"}</strong>
              <small>{revenueByCurrency.length ? revenueByCurrency.map((item) => formatMoney(item.amount, item.currency)).join(" · ") : "No sales have been recorded"} · Contract values, not cash collected</small>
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
                <label className="crm-search-box"><span>⌕</span><input type="search" value={search} onChange={(event) => { salesRequestRef.current += 1; setPage(1); setLoading(true); setSearch(event.target.value); }} placeholder="Search buyer, contact, vehicle, plate or chassis #" aria-label="Search sales records" autoComplete="off"/></label>
                <select value={sortOrder} onChange={(event) => { salesRequestRef.current += 1; setPage(1); setLoading(true); setSortOrder(event.target.value); }} aria-label="Sort sales records">
                  <option value="newest_sale">Newest sale date</option><option value="oldest_sale">Oldest sale date</option><option value="recently_recorded">Recently recorded</option><option value="buyer_asc">Buyer: A–Z</option><option value="vehicle_asc">Vehicle: A–Z</option>
                </select>
              </div>

              <form className="sales-date-filter" onSubmit={applyDateFilter}>
                <div className="sales-date-filter-heading">
                  <div><strong>Filter by sale date</strong><small>Choose a custom period. Leave either date blank for an open-ended range.</small></div>
                  {(appliedDateFrom || appliedDateTo) && <span className="sales-date-active">DATE FILTER ACTIVE</span>}
                </div>
                <div className="sales-date-filter-controls">
                  <label>
                    <span>From</span>
                    <input type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => setDateFrom(event.target.value)} aria-label="Sale date from"/>
                  </label>
                  <label>
                    <span>To</span>
                    <input type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => setDateTo(event.target.value)} aria-label="Sale date to"/>
                  </label>
                  <div className="sales-date-filter-actions">
                    <button className="sales-date-apply" type="submit" disabled={loading}>Apply dates</button>
                    <button className="sales-date-clear" type="button" onClick={clearDateFilter} disabled={loading || (!dateFrom && !dateTo && !appliedDateFrom && !appliedDateTo)}>Clear</button>
                  </div>
                </div>
                {dateFilterError && <p className="sales-date-filter-error" role="alert">{dateFilterError}</p>}
                {(appliedDateFrom || appliedDateTo) && (
                  <p className="sales-date-filter-summary">
                    Applied: {appliedDateFrom ? dateLabel(appliedDateFrom) : "Any date"} – {appliedDateTo ? dateLabel(appliedDateTo) : "Any date"}
                  </p>
                )}
              </form>

              <div className="crm-list-caption"><small>{total === 0 ? "No sales records" : "Showing " + Math.min(total, (page - 1) * 25 + 1) + "–" + Math.min(total, page * 25) + " of " + total + " records"}</small><small>{stats.agreements_on_file.toLocaleString("en-RW")} agreements available</small></div>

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
                      {sale.image_url ? <img src={vehicleMediaUrl(sale.image_url)} alt={vehicleName(sale)} /> : <span>AN.</span>}
                    </span>
                    <span className="sales-row-main">
                      <span className="sales-row-title">{sale.buyer_name}<small>{dateLabel(sale.sale_date)}</small></span>
                      <span className="sales-row-vehicle">{vehicleName(sale)}</span>
                      <span className="sales-row-contact">{sale.buyer_phone}{sale.buyer_email ? " · " + sale.buyer_email : ""}</span>
                      <span className="sales-row-tags"><i>COMPLETED SALE</i>{sale.payment_mode === "installments" && <i className="is-financed">INSTALLMENTS</i>}{sale.has_sale_agreement && <i className="has-agreement">AGREEMENT AVAILABLE</i>}</span>
                    </span>
                    <span className="sales-row-amount">{formatMoney(sale.sale_price_amount, sale.sale_price_currency)}</span>
                    <span className="sales-row-arrow">↗</span>
                  </button>
                ))}
              </div>

              <RecordPagination
                currentPage={page}
                totalPages={pages}
                totalRecords={total}
                pageSize={25}
                itemLabel="sales"
                isLoading={loading}
                ariaLabel="Sales ledger pagination"
                onPageChange={(nextPage) => void loadSales(nextPage, search, appliedDateFrom, appliedDateTo, sortOrder)}
              />
            </section>

            <aside
              ref={detailPanelRef}
              className={"crm-detail-panel sales-detail-panel" + (mobileDetailOpen ? " is-mobile-open" : "")}
              role={isMobileDetailViewport && mobileDetailOpen ? "dialog" : undefined}
              aria-modal={isMobileDetailViewport && mobileDetailOpen ? true : undefined}
              aria-label="Sales record details"
              tabIndex={isMobileDetailViewport && mobileDetailOpen ? -1 : undefined}
            >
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
                    <div className="crm-contact-line"><small>CONTACT NUMBER</small><a href={"tel:" + selected.buyer_phone.replace(/[^+\d]/g, "")}>{selected.buyer_phone}</a></div>
                    <div className="crm-contact-line"><small>EMAIL ADDRESS</small>{selected.buyer_email ? <a href={"mailto:" + selected.buyer_email}>{selected.buyer_email}</a> : <strong>Not provided</strong>}</div>
                  </div>

                  <div className="crm-detail-section">
                    <div className="crm-detail-section-title">TRANSACTION DETAILS</div>
                    <div className="crm-contact-line"><small>FINAL SALE PRICE</small><strong className="sales-final-price">{formatMoney(selected.sale_price_amount, selected.sale_price_currency)}</strong></div>
                    <div className="crm-contact-line"><small>SALE PRICE IN WORDS</small><strong>{selected.sale_price_words || amountToWords(selected.sale_price_amount, selected.sale_price_currency) || "Not available"}</strong></div>
                    <div className="crm-contact-line"><small>DATE OF SALE</small><strong>{dateLabel(selected.sale_date)}</strong></div>
                    <div className="crm-contact-line"><small>PAYMENT ARRANGEMENT</small><strong>{selected.payment_mode === "installments" ? "Installment plan" : "Paid in full"}</strong></div>
                    <div className="crm-contact-line"><small>RECORD CREATED</small><strong>{dateLabel(selected.created_at)}</strong></div>
                    <div className="crm-contact-line"><small>SALE AGREEMENT</small>{selected.has_sale_agreement ? <a href={API_BASE + "/api/admin/vehicles/" + selected.vehicle_id + "/sale-agreement"} target="_blank" rel="noreferrer">Download generated sale agreement PDF ↗</a> : <strong>Not available</strong>}</div>
                  </div>

                  <div className="crm-detail-section">
                    <div className="crm-detail-section-title">VEHICLE INFORMATION</div>
                    <div className="sales-detail-vehicle">
                      {selected.image_url && <img src={vehicleMediaUrl(selected.image_url)} alt={vehicleName(selected)} />}
                      <div><strong>{vehicleName(selected)}</strong><small>{selected.trim || "Standard specification"}</small></div>
                    </div>
                    <div className="crm-contact-line"><small>IT # / NUMBER PLATE</small><strong>{selected.vehicle_identifier || "Not recorded"}</strong></div>
                    <div className="crm-contact-line"><small>CHASSIS #</small><strong>{selected.chassis_number || "Not recorded"}</strong></div>
                    {selected.payment_mode === "installments" && <a className="sales-vehicle-link" href="/admin/installments">Manage installment payments ↗</a>}
                    <div className="crm-contact-line"><small>CURRENT INVENTORY STATUS</small><strong>{vehicleStatusLabel(selected.vehicle_status)}</strong></div>
                    <div className="crm-contact-line"><small>CURRENT LISTING PRICE</small><strong>{selected.listing_price_amount == null ? "Price on request" : formatMoney(selected.listing_price_amount, selected.listing_price_currency)}</strong></div>
                    {selected.vehicle_status !== "sold" && <a className="sales-vehicle-link" href={"/vehicles/" + selected.slug} target="_blank" rel="noreferrer">View public vehicle page ↗</a>}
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
    </>
  );
}
