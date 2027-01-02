"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import "../inquiries/inquiries.css";
import "./installments.css";
import { AdminNavigation } from "../admin-navigation";
import { RecordPagination } from "../../components/record-pagination";
import { vehicleMediaUrl } from "../../lib/media";
import { useMobileDetailDialog } from "../../lib/use-mobile-detail-dialog";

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

function moneyToCents(value: string | number | null | undefined): bigint | null {
  const raw = value == null ? "" : String(value).trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) return null;
  try {
    const whole = BigInt(match[1]);
    const minor = BigInt((match[2] || "").padEnd(2, "0") || "0");
    return whole * BigInt(100) + minor;
  } catch {
    return null;
  }
}

function centsToMoneyString(cents: bigint): string {
  const negative = cents < BigInt(0);
  const absolute = negative ? -cents : cents;
  const whole = (absolute / BigInt(100)).toString();
  const minor = (absolute % BigInt(100)).toString().padStart(2, "0");
  return (negative ? "-" : "") + whole + "." + minor;
}

export default function AdminInstallmentsPage() {
  const [authState, setAuthState] = useState<"checking" | "logged-out" | "logged-in" | "unconfigured">("checking");
  const [adminEmail, setAdminEmail] = useState("");
  const [rows, setRows] = useState<InstallmentRow[]>([]);
  const [summary, setSummary] = useState<InstallmentSummary>(EMPTY_SUMMARY);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("priority");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [asOfDate, setAsOfDate] = useState("");
  const [selected, setSelected] = useState<InstallmentRow | null>(null);
  const [detail, setDetail] = useState<InstallmentPlan | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const detailPanelRef = useRef<HTMLElement | null>(null);
  const paymentConfirmationDialogRef = useRef<HTMLElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);
  const savingPaymentRef = useRef(savingPayment);
  savingPaymentRef.current = savingPayment;
  const [paymentConfirmationOpen, setPaymentConfirmationOpen] = useState(false);
  const [error, setError] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paidOn, setPaidOn] = useState(todayInKigali());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("mobile_money");
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const requestRef = useRef(0);
  const planRequestRef = useRef(0);
  const appliedFiltersRef = useRef({ search: "", status: "all", sort: "priority" });
  const isMobileDetailViewport = useMobileDetailDialog(
    mobileDetailOpen,
    detailPanelRef,
    () => {
      setMobileDetailOpen(false);
      setSelected(null);
      setDetail(null);
    },
    !paymentConfirmationOpen,
    !paymentConfirmationOpen,
  );

  async function loadInstallments(nextPage = page, term = search, status = statusFilter, sort = sortOrder) {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(nextPage), status, sort });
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
    const requestId = ++planRequestRef.current;
    setDetailLoading(true);
    setPaymentError("");
    try {
      const response = await fetch(API_BASE + "/api/admin/installments/" + vehicleId, {
        credentials: "include",
        cache: "no-store",
      });
      const result = await response.json() as DetailApiResult;
      if (requestId !== planRequestRef.current) return;
      if (!response.ok || !result.plan || !result.summary || !result.installments || !result.payments) {
        throw new Error(result.message || "Unable to open this installment plan.");
      }
      setDetail({
        ...(result as InstallmentPlan),
        financialWarnings: result.financialWarnings || [],
      });
    } catch (caught) {
      if (requestId === planRequestRef.current) {
        setPaymentError(caught instanceof Error ? caught.message : "Unable to open this installment plan.");
        setDetail(null);
      }
    } finally {
      if (requestId === planRequestRef.current) setDetailLoading(false);
    }
  }

  useEffect(() => {
    if (authState !== "logged-in") return;
    const previous = appliedFiltersRef.current;
    if (previous.search === search && previous.status === statusFilter && previous.sort === sortOrder) return;
    appliedFiltersRef.current = { search, status: statusFilter, sort: sortOrder };
    const timeout = window.setTimeout(() => {
      void loadInstallments(1, search, statusFilter, sortOrder);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [search, statusFilter, sortOrder, authState]);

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
    if (paymentConfirmationOpen && savingPayment) {
      paymentConfirmationDialogRef.current?.focus();
    }
  }, [paymentConfirmationOpen, savingPayment]);

  useEffect(() => {
    if (!paymentConfirmationOpen) return;

    const dialog = paymentConfirmationDialogRef.current;
    if (!dialog) return;

    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const previousOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    const getFocusable = () => Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]):not([tabindex="-1"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((element) =>
      element.getClientRects().length > 0 &&
      getComputedStyle(element).visibility !== "hidden" &&
      !element.closest('[aria-hidden="true"]'),
    );

    const initialTarget = getFocusable()[0] || dialog;
    initialTarget.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !savingPaymentRef.current) {
        event.preventDefault();
        setPaymentConfirmationOpen(false);
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !dialog.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [paymentConfirmationOpen]);

  async function openPlan(row: InstallmentRow) {
    setSelected(row);
    setDetail(null);
    setPaymentConfirmationOpen(false);
    setMobileDetailOpen(true);
    setPaymentAmount("");
    setPaymentReference("");
    setPaymentNotes("");
    await loadPlan(row.vehicle_id);
  }

  function requestPaymentConfirmation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || savingPayment) return;
    if (!paymentPreview) {
      setPaymentError("Enter a valid payment amount that does not exceed the outstanding balance and can be allocated to the schedule.");
      return;
    }
    setPaymentError("");
    setPaymentConfirmationOpen(true);
  }

  async function recordPayment() {
    if (!detail || savingPayment || !paymentPreview) return;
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
      setPaymentConfirmationOpen(false);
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
    requestRef.current += 1;
    planRequestRef.current += 1;
    await fetch(API_BASE + "/api/admin/auth/logout", {
      method: "POST",
      credentials: "include",
    }).catch(() => undefined);
    setAuthState("logged-out");
    setRows([]);
    setDetail(null);
    setSelected(null);
    setPaymentConfirmationOpen(false);
  }

  const formatCurrencyTotals = (items: CurrencyBalance[]) =>
    items.length ? items.map((item) => formatMoney(item.amount, item.currency)).join(" · ") : "No balance";
  const outstandingLabels = formatCurrencyTotals(summary.outstandingByCurrency);
  const paymentPreview = (() => {
    if (!detail) return null;
    const amountCents = moneyToCents(paymentAmount);
    const outstandingCents = moneyToCents(detail.summary.outstanding);
    if (
      amountCents === null ||
      outstandingCents === null ||
      amountCents <= BigInt(0) ||
      amountCents > outstandingCents
    ) return null;

    let remainingToAllocate = amountCents;
    const allocations: Array<{
      installment_number: number;
      due_date: string;
      scheduled_amount: string;
      current_balance: string;
      applied_amount: string;
      balance_after: string;
    }> = [];
    const orderedInstallments = [...detail.installments].sort((left, right) =>
      left.due_date.localeCompare(right.due_date) || left.installment_number - right.installment_number
    );

    for (const installment of orderedInstallments) {
      if (remainingToAllocate <= BigInt(0)) break;
      const currentBalanceCents = moneyToCents(installment.balance);
      const scheduledCents = moneyToCents(installment.amount);
      if (currentBalanceCents === null || scheduledCents === null) return null;
      if (currentBalanceCents <= BigInt(0)) continue;
      const appliedCents = remainingToAllocate < currentBalanceCents
        ? remainingToAllocate
        : currentBalanceCents;
      const balanceAfterCents = currentBalanceCents - appliedCents;
      allocations.push({
        installment_number: installment.installment_number,
        due_date: installment.due_date,
        scheduled_amount: centsToMoneyString(scheduledCents),
        current_balance: centsToMoneyString(currentBalanceCents),
        applied_amount: centsToMoneyString(appliedCents),
        balance_after: centsToMoneyString(balanceAfterCents),
      });
      remainingToAllocate -= appliedCents;
    }

    if (remainingToAllocate !== BigInt(0) || allocations.length === 0) return null;
    return {
      amountCents,
      outstandingBeforeCents: outstandingCents,
      outstandingAfterCents: outstandingCents - amountCents,
      allocations,
    };
  })();
  const totalPaidBeforeCents = detail ? moneyToCents(detail.summary.totalPaid) : null;
  const totalPaidAfter = paymentPreview && totalPaidBeforeCents !== null
    ? centsToMoneyString(totalPaidBeforeCents + paymentPreview.amountCents)
    : null;

  if (authState === "checking") {
    return <main id="main-content" className="crm-gate" tabIndex={-1}><div className="crm-gate-card"><span className="crm-wordmark">AN<span>.</span></span><h1>Loading installment tracking…</h1></div></main>;
  }
  if (authState === "unconfigured") {
    return <main id="main-content" className="crm-gate" tabIndex={-1}><div className="crm-gate-card"><span className="crm-wordmark">AN<span>.</span></span><h1>Admin access not configured.</h1><a href="/admin">Return to admin setup <b>↗</b></a></div></main>;
  }
  if (authState === "logged-out") {
    return <main id="main-content" className="crm-gate" tabIndex={-1}><div className="crm-gate-card"><span className="crm-wordmark">AN<span>.</span></span><h1>Sign in to view installment tracking.</h1><a href="/admin">Go to secure admin sign in <b>↗</b></a></div></main>;
  }

  return (
    <main id="main-content" className="crm-shell installments-shell" tabIndex={-1}>
      <AdminNavigation active="installments" adminEmail={adminEmail} onSignOut={handleLogout} disabled={mobileDetailOpen}/>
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

          <p className="installments-summary-note" role="note">Summary cards and status counts cover all financed sales. Search, status and sorting controls below only change the payment list.</p>

          {error && <div className="crm-error" role="alert">{error}</div>}

          <div className="crm-workspace installments-workspace">
            <section className="crm-inbox-panel installments-inbox">
              <div className="crm-panel-heading">
                <div><h2>Payments <b>{total.toLocaleString("en-RW")}</b></h2></div>
                <button className="crm-refresh" type="button" onClick={() => void loadInstallments()} disabled={loading}>↻ <span>Refresh</span></button>
              </div>

              <div className="crm-search-row installments-search-row">
                <label className="crm-search-box"><span>⌕</span><input type="search" value={search} onChange={(event) => { requestRef.current += 1; setPage(1); setLoading(true); setSearch(event.target.value); }} placeholder="Search buyer, phone, vehicle, plate or chassis #" aria-label="Search installment records" autoComplete="off"/></label>
                <select value={sortOrder} onChange={(event) => { requestRef.current += 1; setPage(1); setLoading(true); setSortOrder(event.target.value); }} aria-label="Sort installment records">
                  <option value="priority">Payment priority</option>
                  <option value="due_soon">Due date: soonest first</option>
                  <option value="due_latest">Due date: latest first</option>
                  <option value="buyer_asc">Buyer: A–Z</option>
                  <option value="balance_desc">Highest remaining balance</option>
                </select>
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
                  <button key={String(value)} type="button" className={statusFilter === value ? "is-active" : ""} aria-pressed={statusFilter === value} onClick={() => { if (statusFilter === String(value)) return; requestRef.current += 1; setPage(1); setLoading(true); setStatusFilter(String(value)); }}>
                    {label}<span>{Number(count).toLocaleString("en-RW")}</span>
                  </button>
                ))}
              </div>

              <div className="crm-list-caption"><small>{total === 0 ? "No installments found" : "Showing " + Math.min(total, (page - 1) * 25 + 1) + "–" + Math.min(total, page * 25) + " of " + total + " installments"}</small><small>{summary.paid.toLocaleString("en-RW")} instalments fully paid</small></div>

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
                onPageChange={(nextPage) => void loadInstallments(nextPage, search, statusFilter, sortOrder)}
              />
            </section>

            <aside
              ref={detailPanelRef}
              className={"crm-detail-panel installments-detail-panel" + (mobileDetailOpen ? " is-mobile-open" : "")}
              role={isMobileDetailViewport && mobileDetailOpen ? "dialog" : undefined}
              aria-modal={isMobileDetailViewport && mobileDetailOpen ? true : undefined}
              aria-label="Installment payment plan details"
              tabIndex={isMobileDetailViewport && mobileDetailOpen ? -1 : undefined}
            >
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
                    {detail.plan.image_url && <img src={vehicleMediaUrl(detail.plan.image_url)} alt={vehicleName(detail.plan)}/>}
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
                      <form onSubmit={requestPaymentConfirmation}>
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
                        <button type="submit" disabled={savingPayment || !paymentAmount || Number(paymentAmount) <= 0}>{savingPayment ? "Recording payment…" : "Review payment"} <b>↗</b></button>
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

          {paymentConfirmationOpen && detail && paymentPreview && (
            <div
              className="installment-confirm-backdrop"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget && !savingPayment) setPaymentConfirmationOpen(false);
              }}
            >
              <section
                ref={paymentConfirmationDialogRef}
                className="installment-confirm-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="installment-confirm-title"
                aria-describedby="installment-confirm-description"
                tabIndex={-1}
                aria-busy={savingPayment}
              >
                <header className="installment-confirm-header">
                  <div>
                    <span className="installment-confirm-kicker">PAYMENT VERIFICATION</span>
                    <h2 id="installment-confirm-title">Confirm installment payment</h2>
                    <p id="installment-confirm-description">Check the payment information and exact schedule allocation before it is permanently recorded.</p>
                  </div>
                  <button type="button" className="installment-confirm-close" aria-label="Close confirmation" disabled={savingPayment} onClick={() => setPaymentConfirmationOpen(false)}>×</button>
                </header>

                <div className="installment-confirm-parties">
                  <div>
                    <small>BUYER</small>
                    <strong>{detail.plan.buyer_name}</strong>
                    <span>{detail.plan.buyer_phone}{detail.plan.buyer_email ? " · " + detail.plan.buyer_email : ""}</span>
                  </div>
                  <div>
                    <small>VEHICLE</small>
                    <strong>{vehicleName(detail.plan)}</strong>
                    <span>{[
                      detail.plan.vehicle_identifier ? "Plate / IT: " + detail.plan.vehicle_identifier : "",
                      detail.plan.chassis_number ? "Chassis: " + detail.plan.chassis_number : "",
                    ].filter(Boolean).join(" · ") || "Vehicle identifiers not provided"}</span>
                  </div>
                </div>

                <div className="installment-confirm-totals">
                  <article className="is-payment">
                    <small>PAYMENT TO RECORD</small>
                    <strong>{formatMoney(centsToMoneyString(paymentPreview.amountCents), detail.plan.sale_price_currency)}</strong>
                  </article>
                  <article>
                    <small>OUTSTANDING BEFORE</small>
                    <strong>{formatMoney(centsToMoneyString(paymentPreview.outstandingBeforeCents), detail.plan.sale_price_currency)}</strong>
                  </article>
                  <article>
                    <small>OUTSTANDING AFTER</small>
                    <strong>{formatMoney(centsToMoneyString(paymentPreview.outstandingAfterCents), detail.plan.sale_price_currency)}</strong>
                  </article>
                </div>

                <div className="installment-confirm-details">
                  <div><small>PAYMENT DATE</small><strong>{dateLabel(paidOn)}</strong></div>
                  <div><small>PAYMENT METHOD</small><strong>{methodLabel(paymentMethod)}</strong></div>
                  <div><small>TRANSACTION REFERENCE</small><strong>{paymentReference.trim() || "Not provided"}</strong></div>
                  <div><small>RECORDED BY</small><strong>{adminEmail || "Current administrator"}</strong></div>
                  <div className="is-wide"><small>INTERNAL NOTE</small><strong>{paymentNotes.trim() || "No internal note"}</strong></div>
                </div>

                <section className="installment-confirm-allocation">
                  <div className="installment-confirm-section-heading">
                    <div>
                      <h3>Payment allocation</h3>
                      <p>Applied to the oldest unpaid installments first, matching the system's posting order.</p>
                    </div>
                    <span>{paymentPreview.allocations.length} installment{paymentPreview.allocations.length === 1 ? "" : "s"}</span>
                  </div>
                  <div className="installment-confirm-table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Installment</th>
                          <th>Due date</th>
                          <th>Balance before</th>
                          <th>Applied now</th>
                          <th>Balance after</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paymentPreview.allocations.map((allocation) => (
                          <tr key={allocation.installment_number}>
                            <td>#{allocation.installment_number}<small>Scheduled {formatMoney(allocation.scheduled_amount, detail.plan.sale_price_currency)}</small></td>
                            <td>{dateLabel(allocation.due_date)}</td>
                            <td>{formatMoney(allocation.current_balance, detail.plan.sale_price_currency)}</td>
                            <td className="is-applied">{formatMoney(allocation.applied_amount, detail.plan.sale_price_currency)}</td>
                            <td>{formatMoney(allocation.balance_after, detail.plan.sale_price_currency)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <div className="installment-confirm-ledger">
                  <div><span>Total collected before this payment</span><strong>{formatMoney(detail.summary.totalPaid, detail.plan.sale_price_currency)}</strong></div>
                  <div><span>Total collected after this payment</span><strong>{totalPaidAfter ? formatMoney(totalPaidAfter, detail.plan.sale_price_currency) : "—"}</strong></div>
                </div>

                {paymentError && <div className="crm-error installment-confirm-error" role="alert">{paymentError}</div>}

                <footer className="installment-confirm-actions">
                  <button type="button" className="installment-confirm-cancel" disabled={savingPayment} onClick={() => setPaymentConfirmationOpen(false)}>Back to edit</button>
                  <button type="button" className="installment-confirm-submit" disabled={savingPayment} onClick={() => void recordPayment()}>
                    {savingPayment ? "Recording payment…" : "Confirm & record payment"}
                    {!savingPayment && <span>↗</span>}
                  </button>
                </footer>
              </section>
            </div>
          )}

          <footer className="sales-page-footer installments-page-footer"><span>PRIVATE PAYMENT LEDGER</span><span>Payments are append-only records. Agreed prices and schedules are protected after payments have been recorded.</span></footer>
        </div>
      </section>
    </main>
  );
}
