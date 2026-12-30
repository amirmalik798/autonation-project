"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import "../inquiries/inquiries.css";
import "./installments.css";
import { AdminNavigation } from "../admin-navigation";
import { RecordPagination } from "../../components/record-pagination";

type InstallmentStatus = "overdue" | "due" | "upcoming" | "paid";
type PaymentMethod = "cash" | "bank_transfer" | "mobile_money" | "card" | "cheque" | "other";

type InstallmentRow = {
  id: string;
  vehicle_id: string;
  installment_number: number;
  due_date: string;
  installment_amount: string;
  amount_paid: string;
  balance: string;
  currency: string;
  buyer_name: string;
  buyer_phone: string;
  buyer_email: string | null;
  make: string;
  model: string;
  trim: string | null;
  model_year: number;
  vehicle_identifier: string | null;
  chassis_number: string | null;
  slug: string;
  image_url: string;
  status: InstallmentStatus;
};

type CurrencyBalance = { currency: string; amount: string };

type InstallmentSummary = {
  overdue: number;
  due: number;
  upcoming: number;
  paid: number;
  dueThisMonth: number;
  dueThisMonthByCurrency: CurrencyBalance[];
  outstandingByCurrency: CurrencyBalance[];
  overdueByCurrency: CurrencyBalance[];
  dueByCurrency: CurrencyBalance[];
  upcomingByCurrency: CurrencyBalance[];
};

type PaymentAllocation = { installment_number: number; amount: string };

type PaymentRecord = {
  id: string;
  payment_type: "down_payment" | "installment";
  amount: string;
  currency: string;
  paid_on: string;
  method: PaymentMethod;
  reference: string | null;
  notes: string | null;
  recorded_by: string;
  created_at: string;
  allocations: PaymentAllocation[];
};

type ScheduleRow = {
  id: string;
  installment_number: number;
  due_date: string;
  amount: string;
  amount_paid: string;
  balance: string;
  status: InstallmentStatus;
};

type InstallmentPlan = {
  plan: {
    vehicle_id: string;
    buyer_name: string;
    buyer_phone: string;
    buyer_email: string | null;
    sale_price_amount: string;
    sale_price_currency: string;
    sale_date: string;
    down_payment_amount: string;
    installment_frequency: "weekly" | "biweekly" | "monthly";
    installment_count: number;
    first_installment_date: string;
    make: string;
    model: string;
    trim: string | null;
    model_year: number;
    vehicle_identifier: string | null;
    chassis_number: string | null;
    slug: string;
    image_url: string;
  };
  installments: ScheduleRow[];
  payments: PaymentRecord[];
  asOfDate: string;
  financialWarnings?: string[];
  summary: {
    totalPaid: string;
    outstanding: string;
    overdueAmount: string;
    dueAmount: string;
    upcomingAmount: string;
    nextDueDate: string | null;
    nextDueAmount: string;
    paidInstallments: number;
    totalInstallments: number;
  };
};

type ApiResult = {
  message?: string;
  authenticated?: boolean;
  configured?: boolean;
  email?: string;
  installments?: InstallmentRow[];
  count?: number;
  page?: number;
  pages?: number;
  asOfDate?: string;
  summary?: InstallmentSummary;
};

type DetailApiResult = {
  message?: string;
  plan?: InstallmentPlan["plan"];
  installments?: ScheduleRow[];
  payments?: PaymentRecord[];
  asOfDate?: string;
  financialWarnings?: string[];
  summary?: InstallmentPlan["summary"];
};

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\/$/, "");
const EMPTY_SUMMARY: InstallmentSummary = {
  overdue: 0,
  due: 0,
  upcoming: 0,
  paid: 0,
  dueThisMonth: 0,
  dueThisMonthByCurrency: [],
  outstandingByCurrency: [],
  overdueByCurrency: [],
  dueByCurrency: [],
  upcomingByCurrency: [],
};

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

function todayInKigali() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Kigali",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return values.year + "-" + values.month + "-" + values.day;
}

function vehicleName(row: { model_year: number; make: string; model: string; trim?: string | null }) {
  return [row.model_year, row.make, row.model, row.trim].filter(Boolean).join(" ");
}

function methodLabel(method: string) {
  return ({
    cash: "Cash",
    bank_transfer: "Bank transfer",
    mobile_money: "Mobile Money",
    card: "Card",
    cheque: "Cheque",
    other: "Other",
  } as Record<string, string>)[method] || method;
}

function statusLabel(status: InstallmentStatus) {
  return ({
    overdue: "Overdue",
    due: "Due today",
    upcoming: "Upcoming",
    paid: "Paid",
  } as Record<InstallmentStatus, string>)[status];
}

export default function AdminInstallmentsPage() {
  const [authState, setAuthState] = useState<"checking" | "logged-out" | "logged-in" | "unconfigured">("checking");
  const [adminEmail, setAdminEmail] = useState("");
  const [rows, setRows] = useState<InstallmentRow[]>([]);
  const [summary, setSummary] = useState<InstallmentSummary>(EMPTY_SUMMARY);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [asOfDate, setAsOfDate] = useState("");
  const [selected, setSelected] = useState<InstallmentRow | null>(null);
  const [detail, setDetail] = useState<InstallmentPlan | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);
  const [error, setError] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paidOn, setPaidOn] = useState(todayInKigali());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("mobile_money");
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const requestRef = useRef(0);
  const appliedFiltersRef = useRef({ search: "", status: "all" });

  async function loadInstallments(nextPage = page, term = search, status = statusFilter) {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(nextPage), status });
    if (term.trim()) params.set("q", term.trim());

    try {
      const response = await fetch(API_BASE + "/api/admin/installments?" + params.toString(), {
        credentials: "include",
        cache: "no-store",
      });
      const result = await response.json() as ApiResult;
      if (requestId !== requestRef.current) return;
      if (!response.ok) throw new Error(result.message || "Unable to load installment records.");
      setRows(result.installments || []);
      setSummary(result.summary || EMPTY_SUMMARY);
      setPage(result.page || nextPage);
      setPages(result.pages || 1);
      setTotal(result.count || 0);
      setAsOfDate(result.asOfDate || "");
    } catch (caught) {
      if (requestId === requestRef.current) {
        setError(caught instanceof Error ? caught.message : "Unable to load installment records.");
      }
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }

  async function loadPlan(vehicleId: string) {
    setDetailLoading(true);
    setPaymentError("");
    try {
      const response = await fetch(API_BASE + "/api/admin/installments/" + vehicleId, {
        credentials: "include",
        cache: "no-store",
      });
      const result = await response.json() as DetailApiResult;
      if (!response.ok || !result.plan || !result.summary || !result.installments || !result.payments) {
        throw new Error(result.message || "Unable to open this installment plan.");
      }
      setDetail({
        ...(result as InstallmentPlan),
        financialWarnings: result.financialWarnings || [],
      });
    } catch (caught) {
      setPaymentError(caught instanceof Error ? caught.message : "Unable to open this installment plan.");
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }

  useEffect(() => {
    if (authState !== "logged-in") return;
    const previous = appliedFiltersRef.current;
    if (previous.search === search && previous.status === statusFilter) return;
    appliedFiltersRef.current = { search, status: statusFilter };
    const timeout = window.setTimeout(() => {
      void loadInstallments(1, search, statusFilter);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [search, statusFilter, authState]);

  useEffect(() => {
    let active = true;
    fetch(API_BASE + "/api/admin/auth/session", {
      credentials: "include",
      cache: "no-store",
    }).then(async (response) => {
      const result = await response.json() as ApiResult;
      if (!active) return;
      if (result.configured === false) {
        setAuthState("unconfigured");
      } else if (response.ok && result.authenticated) {
        setAdminEmail(result.email || "");
        setAuthState("logged-in");
        void loadInstallments(1, "", "all");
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

  async function openPlan(row: InstallmentRow) {
    setSelected(row);
    setDetail(null);
    setMobileDetailOpen(true);
    setPaymentAmount("");
    setPaymentReference("");
    setPaymentNotes("");
    await loadPlan(row.vehicle_id);
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || savingPayment) return;
    setSavingPayment(true);
    setPaymentError("");
    try {
      const response = await fetch(API_BASE + "/api/admin/installments/" + detail.plan.vehicle_id, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          amount: paymentAmount,
          paidOn,
          method: paymentMethod,
          reference: paymentReference,
          notes: paymentNotes,
        }),
      });
      const result = await response.json() as ApiResult;
      if (!response.ok) throw new Error(result.message || "Could not record this payment.");
      setPaymentAmount("");
      setPaymentReference("");
      setPaymentNotes("");
      setPaidOn(todayInKigali());
      await loadPlan(detail.plan.vehicle_id);
      await loadInstallments(page, search, statusFilter);
    } catch (caught) {
      setPaymentError(caught instanceof Error ? caught.message : "Could not record this payment.");
    } finally {
      setSavingPayment(false);
    }
  }

  async function handleLogout() {
    await fetch(API_BASE + "/api/admin/auth/logout", {
      method: "POST",
      credentials: "include",
    }).catch(() => undefined);
    setAuthState("logged-out");
    setRows([]);
    setDetail(null);
    setSelected(null);
  }

  const formatCurrencyTotals = (items: CurrencyBalance[]) =>
    items.length ? items.map((item) => formatMoney(item.amount, item.currency)).join(" · ") : "No balance"; 
  const outstandingLabels = formatCurrencyTotals(summary.outstandingByCurrency);

  if (authState === "checking") {
    return <main id="main-content" className="crm-gate"><div className="crm-gate-card"><span className="crm-wordmark">AN<span>.</span></span><h1>Loading installment tracking…</h1></div></main>;
  }
  if (authState === "unconfigured") {
    return <main id="main-content" className="crm-gate"><div className="crm-gate-card"><span className="crm-wordmark">AN<span>.</span></span><h1>Admin access not configured.</h1><a href="/admin">Return to admin setup <b>↗</b></a></div></main>;
  }
  if (authState === "logged-out") {
    return <main id="main-content" className="crm-gate"><div className="crm-gate-card"><span className="crm-wordmark">AN<span>.</span></span><h1>Sign in to view installment tracking.</h1><a href="/admin">Go to secure admin sign in <b>↗</b></a></div></main>;
  }

  return (
    <main className="crm-shell installments-shell">
      <AdminNavigation active="installments" adminEmail={adminEmail} onSignOut={handleLogout}/>
      <section className="crm-main">
        <header className="crm-topbar"><a href="/" target="_blank" rel="noreferrer">Open website <span>↗</span></a></header>
        <div id="main-content" tabIndex={-1} className="crm-content">
          <div className="crm-page-heading installments-page-heading">
            <div>
              <h1>Installment tracking</h1>
              <p>See what is due, check remaining balances and record customer payments.</p>
            </div>
            <span className="installments-as-of">STATUS AS OF {dateLabel(asOfDate || todayInKigali())}</span>
          </div>

          <section className="crm-stats-grid installments-stats" aria-label="Payment overview">
            <article className="crm-stat-card crm-stat-urgent">
              <div className="crm-stat-top"><span>OVERDUE</span><i>!</i></div>
              <strong>{formatCurrencyTotals(summary.overdueByCurrency)}</strong>
              <small>{summary.overdue.toLocaleString("en-RW")} unpaid payments past due</small>
            </article>
            <article className="crm-stat-card">
              <div className="crm-stat-top"><span>DUE TODAY</span><i>◷</i></div>
              <strong>{formatCurrencyTotals(summary.dueByCurrency)}</strong>
              <small>{summary.due.toLocaleString("en-RW")} payments due today</small>
            </article>
            <article className="crm-stat-card">
              <div className="crm-stat-top"><span>DUE THIS MONTH</span><i>▦</i></div>
              <strong>{formatCurrencyTotals(summary.dueThisMonthByCurrency)}</strong>
              <small>{summary.dueThisMonth.toLocaleString("en-RW")} unpaid payments this month</small>
            </article>
            <article className="crm-stat-card installments-outstanding-card">
              <div className="crm-stat-top"><span>REMAINING TO COLLECT</span><i>RWF</i></div>
              <strong>{outstandingLabels}</strong>
              <small>Outstanding across all financed sales</small>
            </article>
          </section>

          {error && <div className="crm-error" role="alert">{error}</div>}

          <div className="crm-workspace installments-workspace">
            <section className="crm-inbox-panel installments-inbox">
              <div className="crm-panel-heading">
                <div><h2>Payments <b>{total.toLocaleString("en-RW")}</b></h2></div>
                <button className="crm-refresh" type="button" onClick={() => void loadInstallments()} disabled={loading}>↻ <span>Refresh</span></button>
              </div>

              <div className="crm-search-row installments-search-row">
                <label className="crm-search-box"><span>⌕</span><input type="search" value={search} onChange={(event) => { setPage(1); setSearch(event.target.value); }} placeholder="Search buyer, phone, vehicle, plate or chassis #" aria-label="Search installment records" autoComplete="off"/></label>
              </div>

              <div className="installments-status-tabs" role="group" aria-label="Filter installment status">
                {[
                  ["all", "All", summary.overdue + summary.due + summary.upcoming + summary.paid],
                  ["overdue", "Overdue", summary.overdue],
                  ["due", "Due today", summary.due],
                  ["due_this_month", "Due this month", summary.dueThisMonth],
                  ["upcoming", "Upcoming", summary.upcoming],
                  ["paid", "Paid", summary.paid],
                ].map(([value, label, count]) => (
                  <button key={String(value)} type="button" className={statusFilter === value ? "is-active" : ""} aria-pressed={statusFilter === value} onClick={() => { setPage(1); setStatusFilter(String(value)); }}>
                    {label}<span>{Number(count).toLocaleString("en-RW")}</span>
                  </button>
                ))}
              </div>

              <div className="crm-list-caption"><small>{total === 0 ? "No installments found" : "Showing " + Math.min(total, (page - 1) * 25 + 1) + "–" + Math.min(total, page * 25) + " of " + total + " installments"}</small><small>{summary.paid.toLocaleString("en-RW")} paid in full</small></div>

              <div className="installments-record-list" aria-busy={loading}>
                {loading ? (
                  <div className="crm-list-empty"><span className="crm-loader"/> Loading repayment schedule…</div>
                ) : rows.length === 0 ? (
                  <div className="crm-list-empty"><span>◷</span><strong>No matching installments.</strong><small>Financed sales appear here after they are created in the vehicle editor.</small></div>
                ) : rows.map((row) => (
                  <button key={row.id} type="button" className={"installment-record-row" + (selected?.id === row.id ? " is-selected" : "")} onClick={() => void openPlan(row)}>
                    <span className="installment-record-main">
                      <span className="installment-record-title">{row.buyer_name}<small>Payment #{row.installment_number} · {dateLabel(row.due_date)}</small></span>
                      <span className="installment-record-vehicle">{vehicleName(row)}</span>
                      <span className="installment-record-contact">{row.buyer_phone}{row.vehicle_identifier ? " · " + row.vehicle_identifier : ""}{row.chassis_number ? " · Chassis " + row.chassis_number : ""}</span>
                    </span>
                    <span className="installment-record-money"><strong>{formatMoney(row.balance, row.currency)}</strong><small>Still to pay</small><i className={"installment-status status-" + row.status}>{statusLabel(row.status)}</i></span>
                    <span className="installment-record-arrow">↗</span>
                  </button>
                ))}
              </div>

              <RecordPagination
                currentPage={page}
                totalPages={pages}
                totalRecords={total}
                pageSize={25}
                itemLabel="installments"
                isLoading={loading}
                ariaLabel="Installment schedule pagination"
                onPageChange={(nextPage) => void loadInstallments(nextPage, search, statusFilter)}
              />
            </section>

            <aside className={"crm-detail-panel installments-detail-panel" + (mobileDetailOpen ? " is-mobile-open" : "")}>
              <div className="crm-mobile-detail-head"><button type="button" onClick={() => setMobileDetailOpen(false)}>← Back to schedule</button><span>PAYMENT PLAN</span></div>
              {detailLoading ? (
                <div className="crm-detail-empty"><span className="crm-loader"/><p>Loading payment plan…</p></div>
              ) : !detail ? (
                <div className="crm-detail-empty"><span className="crm-detail-empty-icon">↖</span><strong>Select an installment.</strong><p>Review the customer's repayment plan, payment history and remaining balance.</p></div>
              ) : (
                <>
                  <div className="crm-detail-heading">
                    <div><span className="crm-kicker">PAYMENT PLAN</span></div>
                    <a className="installment-sales-link" href="/admin/sales">Sale record ↗</a>
                  </div>

                  <div className="installment-buyer-card">
                    {detail.plan.image_url && <img src={detail.plan.image_url.startsWith("http") ? detail.plan.image_url : API_BASE + detail.plan.image_url} alt={vehicleName(detail.plan)}/>}
                    <div><strong>{detail.plan.buyer_name}</strong><span>{vehicleName(detail.plan)}</span><small>{detail.plan.buyer_phone}{detail.plan.vehicle_identifier ? " · " + detail.plan.vehicle_identifier : ""}{detail.plan.chassis_number ? " · Chassis " + detail.plan.chassis_number : ""}</small></div>
                  </div>

                  <div className="installment-plan-summary">
                    <div>
                      <small>REMAINING TO PAY</small>
                      <strong className="is-balance">{formatMoney(detail.summary.outstanding, detail.plan.sale_price_currency)}</strong>
                    </div>
                    <div>
                      <small>NEXT PAYMENT</small>
                      <strong>{detail.summary.nextDueDate ? formatMoney(detail.summary.nextDueAmount, detail.plan.sale_price_currency) : "No payments due"}</strong>
                      <span>{detail.summary.nextDueDate ? dateLabel(detail.summary.nextDueDate) : "Plan complete"}</span>
                    </div>
                  </div>

                  <div className="installment-plan-context">
                    <span>Agreed price <strong>{formatMoney(detail.plan.sale_price_amount, detail.plan.sale_price_currency)}</strong></span>
                    <span>Paid so far <strong>{formatMoney(detail.summary.totalPaid, detail.plan.sale_price_currency)}</strong></span>
                  </div>
                  {detail.financialWarnings && detail.financialWarnings.length > 0 ? (
                    <div className="crm-error" role="alert">
                      <strong>Financial reconciliation required.</strong>
                      <ul>{detail.financialWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
                      <p>New payments are disabled until the sale and repayment records are reconciled.</p>
                    </div>
                  ) : Number(detail.summary.overdueAmount) > 0 ? (
                    <p className="installment-attention-note">Overdue: {formatMoney(detail.summary.overdueAmount, detail.plan.sale_price_currency)}. Record a payment to reduce the overdue balance.</p>
                  ) : (
                    <p className="installment-on-track-note">No overdue balance on this plan.</p>
                  )}

                  {(!detail.financialWarnings || detail.financialWarnings.length === 0) && Number(detail.summary.outstanding) > 0 && (
                    <div className="crm-detail-section installment-record-payment">
                      <div className="crm-detail-section-title">RECORD A PAYMENT</div>
                      <p className="installment-payment-help">Enter the amount received. The system applies it to the oldest unpaid payment first.</p>
                      <form onSubmit={recordPayment}>
                        <label><span>Amount received *</span><input type="number" min="0.01" max={detail.summary.outstanding} step="0.01" required value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} placeholder={"Maximum " + detail.summary.outstanding}/></label>
                        <div className="installment-payment-fields">
                          <label><span>Payment date *</span><input type="date" max={todayInKigali()} required value={paidOn} onChange={(event) => setPaidOn(event.target.value)}/></label>
                          <label><span>Payment method *</span><select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}><option value="mobile_money">Mobile Money</option><option value="bank_transfer">Bank transfer</option><option value="cash">Cash</option><option value="card">Card</option><option value="cheque">Cheque</option><option value="other">Other</option></select></label>
                        </div>
                        <details className="installment-extra-fields">
                          <summary>Optional details</summary>
                          <div className="installment-extra-fields-content">
                            <label><span>Transaction reference</span><input maxLength={120} value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} placeholder="MoMo / bank transaction ID"/></label>
                            <label><span>Internal note</span><textarea rows={2} maxLength={1000} value={paymentNotes} onChange={(event) => setPaymentNotes(event.target.value)} placeholder="Optional payment note"/></label>
                          </div>
                        </details>
                        {paymentError && <div className="crm-error" role="alert">{paymentError}</div>}
                        <button type="submit" disabled={savingPayment || !paymentAmount || Number(paymentAmount) <= 0}>{savingPayment ? "Recording payment…" : "Record payment"} <b>↗</b></button>
                      </form>
                    </div>
                  )}

                  <details className="installment-expandable installment-schedule-details">
                    <summary>Full repayment schedule <span>{detail.summary.paidInstallments}/{detail.summary.totalInstallments} paid</span></summary>
                    <div className="installment-schedule-list">
                      {detail.installments.map((item) => (
                        <div key={item.id} className="installment-schedule-item">
                          <div><strong>Payment #{item.installment_number}</strong><small>{dateLabel(item.due_date)}</small></div>
                          <div><strong>{formatMoney(item.balance, detail.plan.sale_price_currency)}</strong><small>{item.status === "paid" ? "Paid in full" : "Remaining"}</small></div>
                          <i className={"installment-status status-" + item.status}>{statusLabel(item.status)}</i>
                        </div>
                      ))}
                    </div>
                  </details>

                  <details className="installment-expandable installment-history-details">
                    <summary>Payment history <span>{detail.payments.length} records</span></summary>
                    <div className="installment-payment-history">
                      {detail.payments.length === 0 ? <p className="installment-empty-history">No payments recorded yet.</p> : detail.payments.map((payment) => (
                        <article key={payment.id} className="installment-payment-entry">
                          <div><strong>{formatMoney(payment.amount, payment.currency)}</strong><small>{dateLabel(payment.paid_on)} · {methodLabel(payment.method)}</small></div>
                          <span className={payment.payment_type === "down_payment" ? "is-down-payment" : ""}>{payment.payment_type === "down_payment" ? "DOWN PAYMENT" : "PAYMENT"}</span>
                          {payment.reference && <small>Reference: {payment.reference}</small>}
                          {payment.allocations.length > 0 && <small>Applied to payments: {payment.allocations.map((item) => "#" + item.installment_number).join(", ")}</small>}
                          {payment.notes && <p>{payment.notes}</p>}
                          <small>Recorded by {payment.recorded_by}</small>
                          <a className="installment-receipt-link" href={API_BASE + "/api/admin/payments/" + payment.id + "/receipt"} target="_blank" rel="noreferrer">Download payment receipt PDF ↗</a>
                        </article>
                      ))}
                    </div>
                  </details>
                </>
              )}
              {paymentError && !detail && <div className="crm-error" role="alert">{paymentError}</div>}
            </aside>
          </div>

          <footer className="sales-page-footer installments-page-footer"><span>PRIVATE PAYMENT LEDGER</span><span>Payments are append-only records. Agreed prices and schedules are protected after payments have been recorded.</span></footer>
        </div>
      </section>
    </main>
  );
}
