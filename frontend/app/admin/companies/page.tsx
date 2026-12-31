"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import "../admin.css";
import "./companies.css";
import { AdminNavigation } from "../admin-navigation";
import { vehicleMediaUrl } from "../../lib/media";

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\/$/, "");

function companyLogoSrc(path: string) {
  return path.startsWith("blob:") ? path : vehicleMediaUrl(path);
}

type Company = {
  id: string;
  name: string;
  address: string;
  contact_number: string;
  email: string;
  logo_url: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
};

type Result = {
  message?: string;
  companies?: Company[];
  company?: Company;
  authenticated?: boolean;
  configured?: boolean;
  email?: string;
};

export default function AdminCompaniesPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [adminEmail, setAdminEmail] = useState("");
  const [auth, setAuth] = useState<"checking" | "logged-out" | "logged-in" | "unconfigured">("checking");
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [sortOrder, setSortOrder] = useState<"recently_added" | "name_asc" | "name_desc" | "active_first">("recently_added");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [contact, setContact] = useState("");
  const [email, setEmail] = useState("");
  const [logo, setLogo] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [formDirty, setFormDirty] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [pendingCompanyAction, setPendingCompanyAction] = useState<{ company: Company; action: "deactivate" | "delete" } | null>(null);
  const [actionPassword, setActionPassword] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [failedLogoIds, setFailedLogoIds] = useState<Record<string, boolean>>({});
  const [logoPreviewFailed, setLogoPreviewFailed] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const discardDialogRef = useRef<HTMLElement>(null);
  const discardCancelRef = useRef<HTMLButtonElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const deleteDialogRef = useRef<HTMLElement>(null);
  const deleteCancelRef = useRef<HTMLButtonElement>(null);
  const busyRef = useRef(false);
  const formDirtyRef = useRef(false);
  const discardOpenRef = useRef(false);
  const actionBusyRef = useRef(false);
  const listRequestRef = useRef(0);
  busyRef.current = busy;
  formDirtyRef.current = formDirty;
  discardOpenRef.current = discardConfirmOpen;
  actionBusyRef.current = actionBusy;

  const load = useCallback(async () => {
    const requestId = ++listRequestRef.current;
    setLoading(true);
    setPageError("");
    try {
      const response = await fetch(API_BASE + "/api/admin/companies", {
        credentials: "include",
        cache: "no-store",
      });
      const result = await response.json() as Result;
      if (requestId !== listRequestRef.current) return;
      if (!response.ok) throw new Error(result.message || "Unable to load companies.");
      setCompanies(result.companies || []);
      setHasLoaded(true);
    } catch (caught) {
      if (requestId !== listRequestRef.current) return;
      throw caught;
    } finally {
      if (requestId === listRequestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch(API_BASE + "/api/admin/auth/session", { credentials: "include", cache: "no-store" })
      .then(async response => ({ ok: response.ok, data: await response.json() as Result }))
      .then(async ({ ok, data }) => {
        if (!active) return;
        if (data.configured === false) {
          setAuth("unconfigured");
          return;
        }
        if (!ok || !data.authenticated) {
          setAuth("logged-out");
          return;
        }
        setAdminEmail(data.email || "Administrator");
        setAuth("logged-in");
        try {
          await load();
        } catch (caught) {
          if (active) setPageError(caught instanceof Error ? caught.message : "Unable to load companies.");
        }
      })
      .catch(() => {
        if (active) setAuth("logged-out");
      });
    return () => { active = false; };
  }, [load]);

  useEffect(() => {
    if (!logoPreview.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(logoPreview);
  }, [logoPreview]);

  const activeCount = companies.filter(company => company.is_active).length;
  const inactiveCount = companies.length - activeCount;

  const visibleCompanies = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = companies.filter(company => {
      const matchesSearch = !term || [
        company.name,
        company.address,
        company.contact_number,
        company.email,
      ].some(value => value.toLowerCase().includes(term));
      const matchesStatus = statusFilter === "all"
        || (statusFilter === "active" ? company.is_active : !company.is_active);
      return matchesSearch && matchesStatus;
    });

    return filtered.sort((a, b) => {
      if (sortOrder === "name_asc") return a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });
      if (sortOrder === "name_desc") return b.name.localeCompare(a.name, undefined, { sensitivity: "base", numeric: true });
      if (sortOrder === "active_first") return Number(b.is_active) - Number(a.is_active) || a.name.localeCompare(b.name);
      const aDate = Date.parse(a.created_at || a.updated_at || "") || 0;
      const bDate = Date.parse(b.created_at || b.updated_at || "") || 0;
      return bDate - aDate || a.name.localeCompare(b.name);
    });
  }, [companies, search, sortOrder, statusFilter]);

  const clearForm = useCallback(() => {
    setEditing(null);
    setName("");
    setAddress("");
    setContact("");
    setEmail("");
    setLogo(null);
    setLogoPreview("");
    setLogoPreviewFailed(false);
    setFormError("");
    formDirtyRef.current = false;
    setFormDirty(false);
    discardOpenRef.current = false;
    setDiscardConfirmOpen(false);
  }, []);

  function markFormDirty() {
    formDirtyRef.current = true;
    setFormDirty(true);
  }

  function openCreate() {
    clearForm();
    setNotice("");
    setDrawerOpen(true);
  }

  function openEdit(company: Company) {
    setEditing(company);
    setName(company.name);
    setAddress(company.address);
    setContact(company.contact_number);
    setEmail(company.email);
    setLogo(null);
    setLogoPreview(company.logo_url || "");
    setLogoPreviewFailed(false);
    setFormError("");
    formDirtyRef.current = false;
    setFormDirty(false);
    setNotice("");
    setDrawerOpen(true);
  }

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    clearForm();
  }, [clearForm]);

  const requestCloseDrawer = useCallback(() => {
    if (busyRef.current) return;
    if (formDirtyRef.current) {
      discardOpenRef.current = true;
      setDiscardConfirmOpen(true);
      return;
    }
    closeDrawer();
  }, [closeDrawer]);

  useEffect(() => {
    if (!drawerOpen) return;
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousBodyOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    drawerRef.current?.querySelector<HTMLElement>(
      'input:not([disabled]):not([type="file"]), textarea:not([disabled])',
    )?.focus();

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (discardOpenRef.current) {
          discardOpenRef.current = false;
          setDiscardConfirmOpen(false);
        } else {
          requestCloseDrawer();
        }
        return;
      }
      if (event.key !== "Tab") return;

      const focusScope = discardOpenRef.current ? discardDialogRef.current : drawerRef.current;
      const focusable = Array.from(
        focusScope?.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled), input:not(:disabled):not([tabindex="-1"]), textarea:not(:disabled), select:not(:disabled)',
        ) || [],
      ).filter(element =>
        element.getClientRects().length > 0
        && getComputedStyle(element).visibility !== "hidden"
        && !element.closest('[aria-hidden="true"]'),
      );
      if (!focusable.length) {
        event.preventDefault();
        focusScope?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      if (returnFocus?.isConnected) returnFocus.focus();
    };
  }, [drawerOpen, requestCloseDrawer]);

  const discardWasOpenRef = useRef(false);
  useEffect(() => {
    if (!drawerOpen) return;
    if (discardConfirmOpen) {
      discardWasOpenRef.current = true;
      discardCancelRef.current?.focus();
    } else if (discardWasOpenRef.current) {
      discardWasOpenRef.current = false;
      closeButtonRef.current?.focus();
    }
  }, [discardConfirmOpen, drawerOpen]);

  useEffect(() => {
    if (drawerOpen && busy) drawerRef.current?.focus();
  }, [drawerOpen, busy]);

  useEffect(() => {
    if (!pendingCompanyAction) return;
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousBodyOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    deleteCancelRef.current?.focus();

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (!actionBusyRef.current) closeCompanyAction();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(
        deleteDialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)') || [],
      ).filter(element => element.getClientRects().length > 0);
      if (!focusable.length) {
        event.preventDefault();
        deleteDialogRef.current?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      if (returnFocus?.isConnected) returnFocus.focus();
    };
  }, [pendingCompanyAction]);

  useEffect(() => {
    if (pendingCompanyAction) {
      deleteDialogRef.current?.querySelector<HTMLInputElement>('input[type="password"]')?.focus();
    }
  }, [pendingCompanyAction]);

  function chooseLogo(file: File | null) {
    if (!file) return;
    const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
    if (!allowedTypes.has(file.type)) {
      setFormError("Choose a JPG, PNG, WebP or AVIF image.");
      return;
    }
    if (file.size <= 0 || file.size > 50 * 1024 * 1024) {
      setFormError("The company logo must be no larger than 50 MB.");
      return;
    }
    setFormError("");
    setLogo(file);
    setLogoPreview(URL.createObjectURL(file));
    setLogoPreviewFailed(false);
    markFormDirty();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current) return;
    if (!name.trim() || !address.trim() || !contact.trim() || !email.trim()) {
      setFormError("Complete the company name, business address, contact number and email address.");
      return;
    }
    const wasEditing = Boolean(editing);
    busyRef.current = true;
    setBusy(true);
    setFormError("");
    setPageError("");

    const form = new FormData();
    if (editing) form.set("id", editing.id);
    form.set("name", name.trim());
    form.set("address", address.trim());
    form.set("contact_number", contact.trim());
    form.set("email", email.trim());
    if (editing) {
      form.set("is_active", String(editing.is_active));
      form.set("logo_url", editing.logo_url || "");
    }
    if (logo) form.set("logo", logo);

    try {
      const response = await fetch(API_BASE + "/api/admin/companies", {
        method: editing ? "PUT" : "POST",
        credentials: "include",
        body: form,
      });
      const result = await response.json() as Result;
      if (!response.ok) throw new Error(result.message || "Unable to save company.");

      if (result.company) {
        const previousCompany = companies.find(company => company.id === result.company?.id);
        const savedCompany = {
          ...result.company,
          created_at: result.company.created_at || previousCompany?.created_at || new Date().toISOString(),
          updated_at: result.company.updated_at || new Date().toISOString(),
        };
        setCompanies(current => wasEditing
          ? current.map(company => company.id === savedCompany.id ? savedCompany : company)
          : [savedCompany, ...current.filter(company => company.id !== savedCompany.id)]);
        setHasLoaded(true);
        setFailedLogoIds(current => {
          const next = { ...current };
          delete next[savedCompany.id];
          return next;
        });
      }

      formDirtyRef.current = false;
      setFormDirty(false);
      setDrawerOpen(false);
      clearForm();
      setNotice(result.message || (wasEditing ? "Company updated successfully." : "Company created successfully."));

      // A successful save must not look like a failed create just because a
      // subsequent list refresh cannot reach the server.
      try {
        await load();
      } catch {
        setPageError("Company saved successfully, but the list could not refresh. Use Refresh to reload the latest records.");
      }
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Unable to save company.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function requestCompanyAction(company: Company, action: "deactivate" | "delete") {
    setActionPassword("");
    setActionError("");
    setPendingCompanyAction({ company, action });
  }

  function closeCompanyAction() {
    if (actionBusyRef.current) return;
    setPendingCompanyAction(null);
    setActionPassword("");
    setActionError("");
  }

  async function toggle(company: Company) {
    if (company.is_active) {
      requestCompanyAction(company, "deactivate");
      return;
    }
    if (updatingId) return;
    setUpdatingId(company.id);
    setPageError("");
    const form = new FormData();
    form.set("id", company.id);
    form.set("name", company.name);
    form.set("address", company.address);
    form.set("contact_number", company.contact_number);
    form.set("email", company.email);
    form.set("logo_url", company.logo_url || "");
    form.set("is_active", String(!company.is_active));

    try {
      const response = await fetch(API_BASE + "/api/admin/companies", {
        method: "PUT",
        credentials: "include",
        body: form,
      });
      const result = await response.json() as Result;
      if (!response.ok) throw new Error(result.message || "Unable to update company.");
      const updatedCompany = result.company;
      if (updatedCompany) {
        setCompanies(current => current.map(item => item.id === company.id
          ? {
              ...updatedCompany,
              created_at: updatedCompany.created_at || item.created_at,
              updated_at: updatedCompany.updated_at || new Date().toISOString(),
            }
          : item));
        setHasLoaded(true);
      }
      setNotice(result.message || (company.is_active ? "Company deactivated." : "Company activated."));
      try {
        await load();
      } catch {
        setPageError("Company status updated, but the list could not refresh. Use Refresh to reload the latest records.");
      }
    } catch (caught) {
      setPageError(caught instanceof Error ? caught.message : "Unable to update company.");
    } finally {
      setUpdatingId(null);
    }
  }

  async function confirmCompanyAction() {
    const pending = pendingCompanyAction;
    if (!pending || actionBusyRef.current) return;

    actionBusyRef.current = true;
    setActionBusy(true);
    setActionError("");

    try {
      let response: Response;
      if (pending.action === "deactivate") {
        const form = new FormData();
        form.set("id", pending.company.id);
        form.set("name", pending.company.name);
        form.set("address", pending.company.address);
        form.set("contact_number", pending.company.contact_number);
        form.set("email", pending.company.email);
        form.set("logo_url", pending.company.logo_url || "");
        form.set("is_active", "false");
        form.set("confirm_password", actionPassword);

        response = await fetch(API_BASE + "/api/admin/companies", {
          method: "PUT",
          credentials: "include",
          body: form,
        });
      } else {
        response = await fetch(API_BASE + "/api/admin/companies?id=" + encodeURIComponent(pending.company.id), {
          method: "DELETE",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: actionPassword }),
        });
      }

      const result = await response.json() as Result;
      if (!response.ok) throw new Error(result.message || "The company action could not be completed.");

      if (pending.action === "deactivate") {
        if (result.company) {
          const updatedCompany = result.company;
          setCompanies(current => current.map(company => company.id === pending.company.id
            ? {
                ...updatedCompany,
                created_at: updatedCompany.created_at || company.created_at,
                updated_at: updatedCompany.updated_at || new Date().toISOString(),
              }
            : company));
        }
        setNotice(result.message || "Company deactivated.");
      } else {
        setCompanies(current => current.filter(company => company.id !== pending.company.id));
        setNotice(result.message || "Company deleted.");
      }

      setHasLoaded(true);
      setPendingCompanyAction(null);
      setActionPassword("");
      setActionError("");

      try {
        await load();
      } catch {
        setPageError(
          pending.action === "deactivate"
            ? "Company deactivated successfully, but the list could not refresh. Use Refresh to reload the latest records."
            : "Company deleted successfully, but the list could not refresh. Use Refresh to reload the latest records.",
        );
      }
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "The company action could not be completed.");
    } finally {
      actionBusyRef.current = false;
      setActionBusy(false);
    }
  }

  async function refreshCompanies() {
    try {
      await load();
    } catch (caught) {
      setPageError(caught instanceof Error ? caught.message : "Unable to load companies.");
    }
  }

  async function handleLogout() {
    await fetch(API_BASE + "/api/admin/auth/logout", {
      method: "POST",
      credentials: "include",
    });
    window.location.assign("/admin");
  }

  if (auth !== "logged-in") {
    return (
      <main id="main-content" className="admin-gate" tabIndex={-1}>
        <div className="admin-gate-card">
          <span className="admin-brand-mark">AN<span>.</span></span>
          <p>SECURE ADMINISTRATION</p>
          <h1>{auth === "checking" ? "Preparing your workspace…" : auth === "unconfigured" ? "Admin access needs configuration." : "Administrator sign-in required."}</h1>
          {auth === "logged-out" && <a className="admin-back-link" href="/admin">Go to administrator sign in</a>}
        </div>
      </main>
    );
  }

  return (
    <main id="main-content" className="admin-shell companies-shell" tabIndex={-1}>
      <AdminNavigation active="companies" adminEmail={adminEmail} onSignOut={handleLogout} disabled={drawerOpen} />
      <section className="admin-main">
        <header className="admin-topbar">
          <a href="/" target="_blank" rel="noreferrer">Open website <span>↗</span></a>
        </header>

        <div className="admin-content companies-content">
          <div className="admin-page-heading">
            <div>
              <h1>Companies</h1>
              <p>Manage the business identities shown on sale agreements and payment receipts.</p>
            </div>
            <button type="button" className="admin-button admin-button-primary" onClick={openCreate}>
              <span>＋</span> Add company
            </button>
          </div>

          {notice && <div className="companies-notice" role="status">{notice}</div>}
          {pageError && <div className="admin-form-error admin-list-error" role="alert">{pageError}</div>}

          <section className="admin-stats-grid companies-stats" aria-label="Company overview">
            <article className="admin-stat-card admin-stat-total">
              <div className="admin-stat-top"><span>TOTAL COMPANIES</span><i aria-hidden="true">▣</i></div>
              <strong>{companies.length.toLocaleString("en-RW")}</strong>
            </article>
            <article className="admin-stat-card admin-stat-available">
              <div className="admin-stat-top"><span>ACTIVE COMPANIES</span><i aria-hidden="true">●</i></div>
              <strong>{activeCount.toLocaleString("en-RW")}</strong>
            </article>
            <article className="admin-stat-card admin-stat-reserved">
              <div className="admin-stat-top"><span>INACTIVE COMPANIES</span><i aria-hidden="true">◷</i></div>
              <strong>{inactiveCount.toLocaleString("en-RW")}</strong>
            </article>
          </section>

          <section className="admin-inventory-panel companies-list-panel" aria-busy={loading}>
            <div className="admin-panel-heading">
              <div><h2>Registered companies <span>{companies.length.toLocaleString("en-RW")}</span></h2></div>
              <button type="button" className="admin-refresh-button" onClick={() => void refreshCompanies()} disabled={loading}>
                {loading ? "Refreshing…" : "↻ Refresh"}
              </button>
            </div>

            <div className="admin-list-toolbar companies-toolbar">
              <label className="admin-list-search">
                <span>⌕</span>
                <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search company, address, phone or email" aria-label="Search companies" autoComplete="off" />
              </label>
              <select value={statusFilter} onChange={event => setStatusFilter(event.target.value as typeof statusFilter)} aria-label="Filter companies by status">
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
              <select value={sortOrder} onChange={event => setSortOrder(event.target.value as typeof sortOrder)} aria-label="Sort companies">
                <option value="recently_added">Recently added</option>
                <option value="name_asc">Company name: A–Z</option>
                <option value="name_desc">Company name: Z–A</option>
                <option value="active_first">Active first</option>
              </select>
            </div>

            {loading && !hasLoaded ? (
              <div className="admin-list-loading">Loading company profiles…</div>
            ) : pageError && !hasLoaded ? (
              <div className="admin-empty-state">
                <span>!</span>
                <h3>Company profiles could not be loaded.</h3>
                <p>Check your connection, then retry to load the latest company profiles.</p>
                <button type="button" className="admin-button admin-button-primary" onClick={() => void refreshCompanies()} disabled={loading}>
                  {loading ? "Retrying…" : "Retry"}
                </button>
              </div>
            ) : visibleCompanies.length === 0 ? (
              <div className="admin-empty-state">
                <span>▣</span>
                <h3>{companies.length === 0 ? "No companies added yet." : "No matching companies."}</h3>
                <p>{companies.length === 0 ? "Create a company profile before recording a sale. Its details and logo will appear on generated agreements and payment receipts." : "Try another search term or change the status filter."}</p>
                {companies.length === 0
                  ? <button type="button" className="admin-button admin-button-primary" onClick={openCreate}>＋ Add your first company</button>
                  : <button type="button" className="admin-button admin-button-quiet" onClick={() => { setSearch(""); setStatusFilter("all"); }}>Clear search and filters</button>}
              </div>
            ) : (
              <div className="admin-company-list">
                {visibleCompanies.map(company => (
                  <article className="admin-company-row" key={company.id}>
                    <div className="admin-company-logo">
                      {company.logo_url && !failedLogoIds[company.id]
                        ? <img
                            src={companyLogoSrc(company.logo_url)}
                            alt={company.name + " logo"}
                            loading="lazy"
                            onError={() => setFailedLogoIds(current => ({ ...current, [company.id]: true }))}
                          />
                        : <span aria-label={company.name + " logo placeholder"}>{company.name.trim().slice(0, 1).toUpperCase() || "C"}</span>}
                    </div>
                    <div className="admin-company-primary">
                      <span>BUSINESS PROFILE</span>
                      <h3>{company.name}</h3>
                      <p>{company.address}</p>
                      <div className="admin-company-contact">
                        <a href={"tel:" + company.contact_number}>{company.contact_number}</a>
                        <a href={"mailto:" + company.email}>{company.email}</a>
                      </div>
                    </div>
                    <div className="admin-company-status">
                      <span className={"admin-status " + (company.is_active ? "status-available" : "status-hidden")}>{company.is_active ? "Active" : "Inactive"}</span>
                    </div>
                    <div className="admin-company-actions">
                      <button type="button" onClick={() => openEdit(company)} disabled={Boolean(updatingId) || actionBusy}>Edit company</button>
                      <button
                        type="button"
                        onClick={() => void toggle(company)}
                        disabled={Boolean(updatingId) || deleteBusy}
                        className={company.is_active ? "is-danger" : ""}
                        title="Inactive companies cannot be selected for new sales. Existing sale documents remain unchanged."
                      >
                        {updatingId === company.id ? "Updating…" : company.is_active ? "Deactivate" : "Activate"}
                      </button>
                      <button
                        type="button"
                        className="is-delete"
                        onClick={() => { requestCompanyAction(company, "delete"); }}
                        disabled={Boolean(updatingId) || deleteBusy}
                        title="Deletion is allowed only when no saved sales reference this company."
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </section>

      {drawerOpen && (
        <div
          className="company-drawer-backdrop"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) requestCloseDrawer();
          }}
        >
          <section
            ref={drawerRef}
            tabIndex={-1}
            className="company-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="company-drawer-title"
            aria-describedby="company-drawer-description"
          >
            <header className="company-drawer-header">
              <div>
                <span className="admin-kicker">{editing ? "BUSINESS PROFILE" : "NEW BUSINESS PROFILE"}</span>
                <h2 id="company-drawer-title">{editing ? "Edit company" : "Add a company"}</h2>
                <p id="company-drawer-description">Company details are saved with new sales and used to brand their agreements and payment receipts.</p>
              </div>
              <button ref={closeButtonRef} className="admin-icon-button" type="button" onClick={requestCloseDrawer} disabled={busy} aria-label="Close company editor">×</button>
            </header>

            <form className="company-drawer-form" onSubmit={save} aria-busy={busy}>
              <fieldset className="company-drawer-fieldset" disabled={busy}>
              <div className="company-drawer-body">
                <div className="company-form-section-heading">
                  <span>01</span>
                  <div><strong>Company information</strong><small>Enter the official business details used on transaction documents.</small></div>
                </div>

                <div className="company-form-grid">
                  <label className="company-form-full">
                    <span>Company name *</span>
                    <input value={name} onChange={event => { setName(event.target.value); markFormDirty(); }} required maxLength={160} autoComplete="organization" placeholder="Enter the registered company name" />
                  </label>
                  <label className="company-form-full">
                    <span>Business address *</span>
                    <textarea value={address} onChange={event => { setAddress(event.target.value); markFormDirty(); }} required maxLength={500} rows={3} placeholder="Enter the company's full business address" />
                  </label>
                  <label>
                    <span>Contact number *</span>
                    <input value={contact} onChange={event => { setContact(event.target.value); markFormDirty(); }} required maxLength={40} type="tel" autoComplete="tel" placeholder="Enter contact number" />
                  </label>
                  <label>
                    <span>Email address *</span>
                    <input value={email} onChange={event => { setEmail(event.target.value); markFormDirty(); }} required maxLength={254} type="email" autoComplete="email" placeholder="Enter official email address" />
                  </label>
                </div>

                <div className="company-form-section-heading company-logo-heading">
                  <span>02</span>
                  <div><strong>Company branding</strong><small>Add the logo that will appear on sale agreements and payment receipts.</small></div>
                </div>

                <div className="company-logo-upload">
                  <span className="company-logo-upload-preview">
                    {logoPreview && !logoPreviewFailed
                      ? <img src={companyLogoSrc(logoPreview)} alt="Company logo preview" onError={() => setLogoPreviewFailed(true)} />
                      : <span aria-hidden="true">＋</span>}
                  </span>
                  <span className="company-logo-upload-copy">
                    <strong>{logoPreviewFailed ? "Logo preview unavailable" : logoPreview ? "Company logo selected" : "No company logo selected"}</strong>
                    <small>{logo?.name || (logoPreviewFailed ? "Choose a replacement image or verify the stored logo." : "JPG, PNG, WebP or AVIF · maximum 50 MB")}</small>
                    <button type="button" className="company-logo-choose" onClick={() => logoInputRef.current?.click()}>
                      {logoPreview ? "Change logo" : "Choose image"}
                    </button>
                  </span>
                  <input
                    ref={logoInputRef}
                    className="company-logo-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={event => {
                      chooseLogo(event.currentTarget.files?.[0] || null);
                      event.currentTarget.value = "";
                    }}
                  />
                </div>
                {formError && <div className="admin-form-error" role="alert">{formError}</div>}
              </div>
              </fieldset>

              <footer className="company-drawer-footer">
                <button className="admin-button admin-button-quiet" type="button" onClick={requestCloseDrawer} disabled={busy}>Cancel</button>
                <button className="admin-button admin-button-primary" type="submit" disabled={busy}>
                  {busy ? "Saving company…" : editing ? "Save changes" : "Create company"}
                </button>
              </footer>
            </form>

            {discardConfirmOpen && (
              <div
                className="company-discard-backdrop"
                role="presentation"
                onMouseDown={event => {
                  if (event.target === event.currentTarget) {
                    discardOpenRef.current = false;
                    setDiscardConfirmOpen(false);
                  }
                }}
              >
                <section
                  ref={discardDialogRef}
                  className="company-confirm-dialog"
                  role="alertdialog"
                  aria-modal="true"
                  aria-labelledby="company-discard-title"
                  aria-describedby="company-discard-description"
                >
                  <span className="company-confirm-eyebrow">UNSAVED CHANGES</span>
                  <h3 id="company-discard-title">Discard company changes?</h3>
                  <p id="company-discard-description">Your edits and selected logo have not been saved. Keep editing or discard these changes.</p>
                  <div className="company-confirm-actions">
                    <button ref={discardCancelRef} type="button" className="admin-button admin-button-quiet" onClick={() => { discardOpenRef.current = false; setDiscardConfirmOpen(false); }}>Keep editing</button>
                    <button type="button" className="admin-button company-danger-button" onClick={() => { discardOpenRef.current = false; setDiscardConfirmOpen(false); closeDrawer(); }}>Discard changes</button>
                  </div>
                </section>
              </div>
            )}
          </section>
        </div>
      )}

      {pendingCompanyAction && (
        <div
          className="company-confirm-backdrop"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeCompanyAction();
          }}
        >
          <section
            ref={deleteDialogRef}
            tabIndex={-1}
            className="company-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="company-action-title"
            aria-describedby="company-action-description"
          >
            <span className="company-confirm-eyebrow">
              {pendingCompanyAction.action === "delete" ? "PERMANENT ACTION" : "ADMINISTRATOR CONFIRMATION"}
            </span>
            <h3 id="company-action-title">
              {pendingCompanyAction.action === "delete"
                ? `Delete ${pendingCompanyAction.company.name}?`
                : `Deactivate ${pendingCompanyAction.company.name}?`}
            </h3>
            <p id="company-action-description">
              {pendingCompanyAction.action === "delete"
                ? "This permanently removes the company profile and its logo. Companies linked to saved sales cannot be deleted; deactivate those companies instead."
                : "This company will no longer be available when recording new sales. Existing sales and issued documents will remain unchanged."}
            </p>
            <label className="company-confirm-password-field">
              <span>Administrator password *</span>
              <input
                type="password"
                value={actionPassword}
                onChange={event => setActionPassword(event.target.value)}
                autoComplete="current-password"
                maxLength={512}
                required
                disabled={actionBusy}
                placeholder="Enter your administrator password"
                onKeyDown={event => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void confirmCompanyAction();
                  }
                }}
              />
            </label>
            {actionError && <div className="admin-form-error" role="alert">{actionError}</div>}
            <div className="company-confirm-actions">
              <button ref={deleteCancelRef} type="button" className="admin-button admin-button-quiet" onClick={closeCompanyAction} disabled={actionBusy}>Cancel</button>
              <button type="button" className="admin-button company-danger-button" onClick={() => void confirmCompanyAction()} disabled={actionBusy || !actionPassword}>
                {actionBusy
                  ? pendingCompanyAction.action === "delete" ? "Deleting…" : "Deactivating…"
                  : pendingCompanyAction.action === "delete" ? "Confirm deletion" : "Confirm deactivation"}
              </button>
            </div>
          </section>
        </div>
      )}
"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import "../admin.css";
import "./companies.css";
import { AdminNavigation } from "../admin-navigation";
import { vehicleMediaUrl } from "../../lib/media";

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\/$/, "");

function companyLogoSrc(path: string) {
  return path.startsWith("blob:") ? path : vehicleMediaUrl(path);
}

type Company = {
  id: string;
  name: string;
  address: string;
  contact_number: string;
  email: string;
  logo_url: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
};

type Result = {
  message?: string;
  companies?: Company[];
  company?: Company;
  authenticated?: boolean;
  configured?: boolean;
  email?: string;
};

export default function AdminCompaniesPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [adminEmail, setAdminEmail] = useState("");
  const [auth, setAuth] = useState<"checking" | "logged-out" | "logged-in" | "unconfigured">("checking");
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [sortOrder, setSortOrder] = useState<"recently_added" | "name_asc" | "name_desc" | "active_first">("recently_added");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [contact, setContact] = useState("");
  const [email, setEmail] = useState("");
  const [logo, setLogo] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [formDirty, setFormDirty] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [pendingCompanyAction, setPendingCompanyAction] = useState<{ company: Company; action: "deactivate" | "delete" } | null>(null);
  const [actionPassword, setActionPassword] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [failedLogoIds, setFailedLogoIds] = useState<Record<string, boolean>>({});
  const [logoPreviewFailed, setLogoPreviewFailed] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const discardDialogRef = useRef<HTMLElement>(null);
  const discardCancelRef = useRef<HTMLButtonElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const deleteDialogRef = useRef<HTMLElement>(null);
  const deleteCancelRef = useRef<HTMLButtonElement>(null);
  const busyRef = useRef(false);
  const formDirtyRef = useRef(false);
  const discardOpenRef = useRef(false);
  const actionBusyRef = useRef(false);
  const listRequestRef = useRef(0);
  busyRef.current = busy;
  formDirtyRef.current = formDirty;
  discardOpenRef.current = discardConfirmOpen;
  actionBusyRef.current = actionBusy;

  const load = useCallback(async () => {
    const requestId = ++listRequestRef.current;
    setLoading(true);
    setPageError("");
    try {
      const response = await fetch(API_BASE + "/api/admin/companies", {
        credentials: "include",
        cache: "no-store",
      });
      const result = await response.json() as Result;
      if (requestId !== listRequestRef.current) return;
      if (!response.ok) throw new Error(result.message || "Unable to load companies.");
      setCompanies(result.companies || []);
      setHasLoaded(true);
    } catch (caught) {
      if (requestId !== listRequestRef.current) return;
      throw caught;
    } finally {
      if (requestId === listRequestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch(API_BASE + "/api/admin/auth/session", { credentials: "include", cache: "no-store" })
      .then(async response => ({ ok: response.ok, data: await response.json() as Result }))
      .then(async ({ ok, data }) => {
        if (!active) return;
        if (data.configured === false) {
          setAuth("unconfigured");
          return;
        }
        if (!ok || !data.authenticated) {
          setAuth("logged-out");
          return;
        }
        setAdminEmail(data.email || "Administrator");
        setAuth("logged-in");
        try {
          await load();
        } catch (caught) {
          if (active) setPageError(caught instanceof Error ? caught.message : "Unable to load companies.");
        }
      })
      .catch(() => {
        if (active) setAuth("logged-out");
      });
    return () => { active = false; };
  }, [load]);

  useEffect(() => {
    if (!logoPreview.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(logoPreview);
  }, [logoPreview]);

  const activeCount = companies.filter(company => company.is_active).length;
  const inactiveCount = companies.length - activeCount;

  const visibleCompanies = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = companies.filter(company => {
      const matchesSearch = !term || [
        company.name,
        company.address,
        company.contact_number,
        company.email,
      ].some(value => value.toLowerCase().includes(term));
      const matchesStatus = statusFilter === "all"
        || (statusFilter === "active" ? company.is_active : !company.is_active);
      return matchesSearch && matchesStatus;
    });

    return filtered.sort((a, b) => {
      if (sortOrder === "name_asc") return a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });
      if (sortOrder === "name_desc") return b.name.localeCompare(a.name, undefined, { sensitivity: "base", numeric: true });
      if (sortOrder === "active_first") return Number(b.is_active) - Number(a.is_active) || a.name.localeCompare(b.name);
      const aDate = Date.parse(a.created_at || a.updated_at || "") || 0;
      const bDate = Date.parse(b.created_at || b.updated_at || "") || 0;
      return bDate - aDate || a.name.localeCompare(b.name);
    });
  }, [companies, search, sortOrder, statusFilter]);

  const clearForm = useCallback(() => {
    setEditing(null);
    setName("");
    setAddress("");
    setContact("");
    setEmail("");
    setLogo(null);
    setLogoPreview("");
    setLogoPreviewFailed(false);
    setFormError("");
    formDirtyRef.current = false;
    setFormDirty(false);
    discardOpenRef.current = false;
    setDiscardConfirmOpen(false);
  }, []);

  function markFormDirty() {
    formDirtyRef.current = true;
    setFormDirty(true);
  }

  function openCreate() {
    clearForm();
    setNotice("");
    setDrawerOpen(true);
  }

  function openEdit(company: Company) {
    setEditing(company);
    setName(company.name);
    setAddress(company.address);
    setContact(company.contact_number);
    setEmail(company.email);
    setLogo(null);
    setLogoPreview(company.logo_url || "");
    setLogoPreviewFailed(false);
    setFormError("");
    formDirtyRef.current = false;
    setFormDirty(false);
    setNotice("");
    setDrawerOpen(true);
  }

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    clearForm();
  }, [clearForm]);

  const requestCloseDrawer = useCallback(() => {
    if (busyRef.current) return;
    if (formDirtyRef.current) {
      discardOpenRef.current = true;
      setDiscardConfirmOpen(true);
      return;
    }
    closeDrawer();
  }, [closeDrawer]);

  useEffect(() => {
    if (!drawerOpen) return;
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousBodyOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    drawerRef.current?.querySelector<HTMLElement>(
      'input:not([disabled]):not([type="file"]), textarea:not([disabled])',
    )?.focus();

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (discardOpenRef.current) {
          discardOpenRef.current = false;
          setDiscardConfirmOpen(false);
        } else {
          requestCloseDrawer();
        }
        return;
      }
      if (event.key !== "Tab") return;

      const focusScope = discardOpenRef.current ? discardDialogRef.current : drawerRef.current;
      const focusable = Array.from(
        focusScope?.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled), input:not(:disabled):not([tabindex="-1"]), textarea:not(:disabled), select:not(:disabled)',
        ) || [],
      ).filter(element =>
        element.getClientRects().length > 0
        && getComputedStyle(element).visibility !== "hidden"
        && !element.closest('[aria-hidden="true"]'),
      );
      if (!focusable.length) {
        event.preventDefault();
        focusScope?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      if (returnFocus?.isConnected) returnFocus.focus();
    };
  }, [drawerOpen, requestCloseDrawer]);

  const discardWasOpenRef = useRef(false);
  useEffect(() => {
    if (!drawerOpen) return;
    if (discardConfirmOpen) {
      discardWasOpenRef.current = true;
      discardCancelRef.current?.focus();
    } else if (discardWasOpenRef.current) {
      discardWasOpenRef.current = false;
      closeButtonRef.current?.focus();
    }
  }, [discardConfirmOpen, drawerOpen]);

  useEffect(() => {
    if (drawerOpen && busy) drawerRef.current?.focus();
  }, [drawerOpen, busy]);

  useEffect(() => {
    if (!pendingCompanyAction) return;
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousBodyOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    deleteCancelRef.current?.focus();

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (!actionBusyRef.current) closeCompanyAction();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(
        deleteDialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)') || [],
      ).filter(element => element.getClientRects().length > 0);
      if (!focusable.length) {
        event.preventDefault();
        deleteDialogRef.current?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      if (returnFocus?.isConnected) returnFocus.focus();
    };
  }, [pendingCompanyAction]);

  useEffect(() => {
    if (pendingCompanyAction) {
      deleteDialogRef.current?.querySelector<HTMLInputElement>('input[type="password"]')?.focus();
    }
  }, [pendingCompanyAction]);

  function chooseLogo(file: File | null) {
    if (!file) return;
    const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
    if (!allowedTypes.has(file.type)) {
      setFormError("Choose a JPG, PNG, WebP or AVIF image.");
      return;
    }
    if (file.size <= 0 || file.size > 50 * 1024 * 1024) {
      setFormError("The company logo must be no larger than 50 MB.");
      return;
    }
    setFormError("");
    setLogo(file);
    setLogoPreview(URL.createObjectURL(file));
    setLogoPreviewFailed(false);
    markFormDirty();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current) return;
    if (!name.trim() || !address.trim() || !contact.trim() || !email.trim()) {
      setFormError("Complete the company name, business address, contact number and email address.");
      return;
    }
    const wasEditing = Boolean(editing);
    busyRef.current = true;
    setBusy(true);
    setFormError("");
    setPageError("");

    const form = new FormData();
    if (editing) form.set("id", editing.id);
    form.set("name", name.trim());
    form.set("address", address.trim());
    form.set("contact_number", contact.trim());
    form.set("email", email.trim());
    if (editing) {
      form.set("is_active", String(editing.is_active));
      form.set("logo_url", editing.logo_url || "");
    }
    if (logo) form.set("logo", logo);

    try {
      const response = await fetch(API_BASE + "/api/admin/companies", {
        method: editing ? "PUT" : "POST",
        credentials: "include",
        body: form,
      });
      const result = await response.json() as Result;
      if (!response.ok) throw new Error(result.message || "Unable to save company.");

      if (result.company) {
        const previousCompany = companies.find(company => company.id === result.company?.id);
        const savedCompany = {
          ...result.company,
          created_at: result.company.created_at || previousCompany?.created_at || new Date().toISOString(),
          updated_at: result.company.updated_at || new Date().toISOString(),
        };
        setCompanies(current => wasEditing
          ? current.map(company => company.id === savedCompany.id ? savedCompany : company)
          : [savedCompany, ...current.filter(company => company.id !== savedCompany.id)]);
        setHasLoaded(true);
        setFailedLogoIds(current => {
          const next = { ...current };
          delete next[savedCompany.id];
          return next;
        });
      }

      formDirtyRef.current = false;
      setFormDirty(false);
      setDrawerOpen(false);
      clearForm();
      setNotice(result.message || (wasEditing ? "Company updated successfully." : "Company created successfully."));

      // A successful save must not look like a failed create just because a
      // subsequent list refresh cannot reach the server.
      try {
        await load();
      } catch {
        setPageError("Company saved successfully, but the list could not refresh. Use Refresh to reload the latest records.");
      }
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Unable to save company.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function requestCompanyAction(company: Company, action: "deactivate" | "delete") {
    setActionPassword("");
    setActionError("");
    setPendingCompanyAction({ company, action });
  }

  function closeCompanyAction() {
    if (actionBusyRef.current) return;
    setPendingCompanyAction(null);
    setActionPassword("");
    setActionError("");
  }

  async function toggle(company: Company) {
    if (company.is_active) {
      requestCompanyAction(company, "deactivate");
      return;
    }
    if (updatingId) return;
    setUpdatingId(company.id);
    setPageError("");
    const form = new FormData();
    form.set("id", company.id);
    form.set("name", company.name);
    form.set("address", company.address);
    form.set("contact_number", company.contact_number);
    form.set("email", company.email);
    form.set("logo_url", company.logo_url || "");
    form.set("is_active", String(!company.is_active));

    try {
      const response = await fetch(API_BASE + "/api/admin/companies", {
        method: "PUT",
        credentials: "include",
        body: form,
      });
      const result = await response.json() as Result;
      if (!response.ok) throw new Error(result.message || "Unable to update company.");
      const updatedCompany = result.company;
      if (updatedCompany) {
        setCompanies(current => current.map(item => item.id === company.id
          ? {
              ...updatedCompany,
              created_at: updatedCompany.created_at || item.created_at,
              updated_at: updatedCompany.updated_at || new Date().toISOString(),
            }
          : item));
        setHasLoaded(true);
      }
      setNotice(result.message || (company.is_active ? "Company deactivated." : "Company activated."));
      try {
        await load();
      } catch {
        setPageError("Company status updated, but the list could not refresh. Use Refresh to reload the latest records.");
      }
    } catch (caught) {
      setPageError(caught instanceof Error ? caught.message : "Unable to update company.");
    } finally {
      setUpdatingId(null);
    }
  }

  async function confirmCompanyAction() {
    const pending = pendingCompanyAction;
    if (!pending || actionBusyRef.current) return;

    actionBusyRef.current = true;
    setActionBusy(true);
    setActionError("");

    try {
      let response: Response;
      if (pending.action === "deactivate") {
        const form = new FormData();
        form.set("id", pending.company.id);
        form.set("name", pending.company.name);
        form.set("address", pending.company.address);
        form.set("contact_number", pending.company.contact_number);
        form.set("email", pending.company.email);
        form.set("logo_url", pending.company.logo_url || "");
        form.set("is_active", "false");
        form.set("confirm_password", actionPassword);

        response = await fetch(API_BASE + "/api/admin/companies", {
          method: "PUT",
          credentials: "include",
          body: form,
        });
      } else {
        response = await fetch(API_BASE + "/api/admin/companies?id=" + encodeURIComponent(pending.company.id), {
          method: "DELETE",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: actionPassword }),
        });
      }

      const result = await response.json() as Result;
      if (!response.ok) throw new Error(result.message || "The company action could not be completed.");

      if (pending.action === "deactivate") {
        if (result.company) {
          const updatedCompany = result.company;
          setCompanies(current => current.map(company => company.id === pending.company.id
            ? {
                ...updatedCompany,
                created_at: updatedCompany.created_at || company.created_at,
                updated_at: updatedCompany.updated_at || new Date().toISOString(),
              }
            : company));
        }
        setNotice(result.message || "Company deactivated.");
      } else {
        setCompanies(current => current.filter(company => company.id !== pending.company.id));
        setNotice(result.message || "Company deleted.");
      }

      setHasLoaded(true);
      setPendingCompanyAction(null);
      setActionPassword("");
      setActionError("");

      try {
        await load();
      } catch {
        setPageError(
          pending.action === "deactivate"
            ? "Company deactivated successfully, but the list could not refresh. Use Refresh to reload the latest records."
            : "Company deleted successfully, but the list could not refresh. Use Refresh to reload the latest records.",
        );
      }
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "The company action could not be completed.");
    } finally {
      actionBusyRef.current = false;
      setActionBusy(false);
    }
  }

  async function refreshCompanies() {
    try {
      await load();
    } catch (caught) {
      setPageError(caught instanceof Error ? caught.message : "Unable to load companies.");
    }
  }

  async function handleLogout() {
    await fetch(API_BASE + "/api/admin/auth/logout", {
      method: "POST",
      credentials: "include",
    });
    window.location.assign("/admin");
  }

  if (auth !== "logged-in") {
    return (
      <main id="main-content" className="admin-gate" tabIndex={-1}>
        <div className="admin-gate-card">
          <span className="admin-brand-mark">AN<span>.</span></span>
          <p>SECURE ADMINISTRATION</p>
          <h1>{auth === "checking" ? "Preparing your workspace…" : auth === "unconfigured" ? "Admin access needs configuration." : "Administrator sign-in required."}</h1>
          {auth === "logged-out" && <a className="admin-back-link" href="/admin">Go to administrator sign in</a>}
        </div>
      </main>
    );
  }

  return (
    <main id="main-content" className="admin-shell companies-shell" tabIndex={-1}>
      <AdminNavigation active="companies" adminEmail={adminEmail} onSignOut={handleLogout} disabled={drawerOpen} />
      <section className="admin-main">
        <header className="admin-topbar">
          <a href="/" target="_blank" rel="noreferrer">Open website <span>↗</span></a>
        </header>

        <div className="admin-content companies-content">
          <div className="admin-page-heading">
            <div>
              <h1>Companies</h1>
              <p>Manage the business identities shown on sale agreements and payment receipts.</p>
            </div>
            <button type="button" className="admin-button admin-button-primary" onClick={openCreate}>
              <span>＋</span> Add company
            </button>
          </div>

          {notice && <div className="companies-notice" role="status">{notice}</div>}
          {pageError && <div className="admin-form-error admin-list-error" role="alert">{pageError}</div>}

          <section className="admin-stats-grid companies-stats" aria-label="Company overview">
            <article className="admin-stat-card admin-stat-total">
              <div className="admin-stat-top"><span>TOTAL COMPANIES</span><i aria-hidden="true">▣</i></div>
              <strong>{companies.length.toLocaleString("en-RW")}</strong>
            </article>
            <article className="admin-stat-card admin-stat-available">
              <div className="admin-stat-top"><span>ACTIVE COMPANIES</span><i aria-hidden="true">●</i></div>
              <strong>{activeCount.toLocaleString("en-RW")}</strong>
            </article>
            <article className="admin-stat-card admin-stat-reserved">
              <div className="admin-stat-top"><span>INACTIVE COMPANIES</span><i aria-hidden="true">◷</i></div>
              <strong>{inactiveCount.toLocaleString("en-RW")}</strong>
            </article>
          </section>

          <section className="admin-inventory-panel companies-list-panel" aria-busy={loading}>
            <div className="admin-panel-heading">
              <div><h2>Registered companies <span>{companies.length.toLocaleString("en-RW")}</span></h2></div>
              <button type="button" className="admin-refresh-button" onClick={() => void refreshCompanies()} disabled={loading}>
                {loading ? "Refreshing…" : "↻ Refresh"}
              </button>
            </div>

            <div className="admin-list-toolbar companies-toolbar">
              <label className="admin-list-search">
                <span>⌕</span>
                <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search company, address, phone or email" aria-label="Search companies" autoComplete="off" />
              </label>
              <select value={statusFilter} onChange={event => setStatusFilter(event.target.value as typeof statusFilter)} aria-label="Filter companies by status">
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
              <select value={sortOrder} onChange={event => setSortOrder(event.target.value as typeof sortOrder)} aria-label="Sort companies">
                <option value="recently_added">Recently added</option>
                <option value="name_asc">Company name: A–Z</option>
                <option value="name_desc">Company name: Z–A</option>
                <option value="active_first">Active first</option>
              </select>
            </div>

            {loading && !hasLoaded ? (
              <div className="admin-list-loading">Loading company profiles…</div>
            ) : pageError && !hasLoaded ? (
              <div className="admin-empty-state">
                <span>!</span>
                <h3>Company profiles could not be loaded.</h3>
                <p>Check your connection, then retry to load the latest company profiles.</p>
                <button type="button" className="admin-button admin-button-primary" onClick={() => void refreshCompanies()} disabled={loading}>
                  {loading ? "Retrying…" : "Retry"}
                </button>
              </div>
            ) : visibleCompanies.length === 0 ? (
              <div className="admin-empty-state">
                <span>▣</span>
                <h3>{companies.length === 0 ? "No companies added yet." : "No matching companies."}</h3>
                <p>{companies.length === 0 ? "Create a company profile before recording a sale. Its details and logo will appear on generated agreements and payment receipts." : "Try another search term or change the status filter."}</p>
                {companies.length === 0
                  ? <button type="button" className="admin-button admin-button-primary" onClick={openCreate}>＋ Add your first company</button>
                  : <button type="button" className="admin-button admin-button-quiet" onClick={() => { setSearch(""); setStatusFilter("all"); }}>Clear search and filters</button>}
              </div>
            ) : (
              <div className="admin-company-list">
                {visibleCompanies.map(company => (
                  <article className="admin-company-row" key={company.id}>
                    <div className="admin-company-logo">
                      {company.logo_url && !failedLogoIds[company.id]
                        ? <img
                            src={companyLogoSrc(company.logo_url)}
                            alt={company.name + " logo"}
                            loading="lazy"
                            onError={() => setFailedLogoIds(current => ({ ...current, [company.id]: true }))}
                          />
                        : <span aria-label={company.name + " logo placeholder"}>{company.name.trim().slice(0, 1).toUpperCase() || "C"}</span>}
                    </div>
                    <div className="admin-company-primary">
                      <span>BUSINESS PROFILE</span>
                      <h3>{company.name}</h3>
                      <p>{company.address}</p>
                      <div className="admin-company-contact">
                        <a href={"tel:" + company.contact_number}>{company.contact_number}</a>
                        <a href={"mailto:" + company.email}>{company.email}</a>
                      </div>
                    </div>
                    <div className="admin-company-status">
                      <span className={"admin-status " + (company.is_active ? "status-available" : "status-hidden")}>{company.is_active ? "Active" : "Inactive"}</span>
                    </div>
                    <div className="admin-company-actions">
                      <button type="button" onClick={() => openEdit(company)} disabled={Boolean(updatingId) || actionBusy}>Edit company</button>
                      <button
                        type="button"
                        onClick={() => void toggle(company)}
                        disabled={Boolean(updatingId) || deleteBusy}
                        className={company.is_active ? "is-danger" : ""}
                        title="Inactive companies cannot be selected for new sales. Existing sale documents remain unchanged."
                      >
                        {updatingId === company.id ? "Updating…" : company.is_active ? "Deactivate" : "Activate"}
                      </button>
                      <button
                        type="button"
                        className="is-delete"
                        onClick={() => { requestCompanyAction(company, "delete"); }}
                        disabled={Boolean(updatingId) || deleteBusy}
                        title="Deletion is allowed only when no saved sales reference this company."
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </section>

      {drawerOpen && (
        <div
          className="company-drawer-backdrop"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) requestCloseDrawer();
          }}
        >
          <section
            ref={drawerRef}
            tabIndex={-1}
            className="company-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="company-drawer-title"
            aria-describedby="company-drawer-description"
          >
            <header className="company-drawer-header">
              <div>
                <span className="admin-kicker">{editing ? "BUSINESS PROFILE" : "NEW BUSINESS PROFILE"}</span>
                <h2 id="company-drawer-title">{editing ? "Edit company" : "Add a company"}</h2>
                <p id="company-drawer-description">Company details are saved with new sales and used to brand their agreements and payment receipts.</p>
              </div>
              <button ref={closeButtonRef} className="admin-icon-button" type="button" onClick={requestCloseDrawer} disabled={busy} aria-label="Close company editor">×</button>
            </header>

            <form className="company-drawer-form" onSubmit={save} aria-busy={busy}>
              <fieldset className="company-drawer-fieldset" disabled={busy}>
              <div className="company-drawer-body">
                <div className="company-form-section-heading">
                  <span>01</span>
                  <div><strong>Company information</strong><small>Enter the official business details used on transaction documents.</small></div>
                </div>

                <div className="company-form-grid">
                  <label className="company-form-full">
                    <span>Company name *</span>
                    <input value={name} onChange={event => { setName(event.target.value); markFormDirty(); }} required maxLength={160} autoComplete="organization" placeholder="Enter the registered company name" />
                  </label>
                  <label className="company-form-full">
                    <span>Business address *</span>
                    <textarea value={address} onChange={event => { setAddress(event.target.value); markFormDirty(); }} required maxLength={500} rows={3} placeholder="Enter the company's full business address" />
                  </label>
                  <label>
                    <span>Contact number *</span>
                    <input value={contact} onChange={event => { setContact(event.target.value); markFormDirty(); }} required maxLength={40} type="tel" autoComplete="tel" placeholder="Enter contact number" />
                  </label>
                  <label>
                    <span>Email address *</span>
                    <input value={email} onChange={event => { setEmail(event.target.value); markFormDirty(); }} required maxLength={254} type="email" autoComplete="email" placeholder="Enter official email address" />
                  </label>
                </div>

                <div className="company-form-section-heading company-logo-heading">
                  <span>02</span>
                  <div><strong>Company branding</strong><small>Add the logo that will appear on sale agreements and payment receipts.</small></div>
                </div>

                <div className="company-logo-upload">
                  <span className="company-logo-upload-preview">
                    {logoPreview && !logoPreviewFailed
                      ? <img src={companyLogoSrc(logoPreview)} alt="Company logo preview" onError={() => setLogoPreviewFailed(true)} />
                      : <span aria-hidden="true">＋</span>}
                  </span>
                  <span className="company-logo-upload-copy">
                    <strong>{logoPreviewFailed ? "Logo preview unavailable" : logoPreview ? "Company logo selected" : "No company logo selected"}</strong>
                    <small>{logo?.name || (logoPreviewFailed ? "Choose a replacement image or verify the stored logo." : "JPG, PNG, WebP or AVIF · maximum 50 MB")}</small>
                    <button type="button" className="company-logo-choose" onClick={() => logoInputRef.current?.click()}>
                      {logoPreview ? "Change logo" : "Choose image"}
                    </button>
                  </span>
                  <input
                    ref={logoInputRef}
                    className="company-logo-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={event => {
                      chooseLogo(event.currentTarget.files?.[0] || null);
                      event.currentTarget.value = "";
                    }}
                  />
                </div>
                {formError && <div className="admin-form-error" role="alert">{formError}</div>}
              </div>
              </fieldset>

              <footer className="company-drawer-footer">
                <button className="admin-button admin-button-quiet" type="button" onClick={requestCloseDrawer} disabled={busy}>Cancel</button>
                <button className="admin-button admin-button-primary" type="submit" disabled={busy}>
                  {busy ? "Saving company…" : editing ? "Save changes" : "Create company"}
                </button>
              </footer>
            </form>

            {discardConfirmOpen && (
              <div
                className="company-discard-backdrop"
                role="presentation"
                onMouseDown={event => {
                  if (event.target === event.currentTarget) {
                    discardOpenRef.current = false;
                    setDiscardConfirmOpen(false);
                  }
                }}
              >
                <section
                  ref={discardDialogRef}
                  className="company-confirm-dialog"
                  role="alertdialog"
                  aria-modal="true"
                  aria-labelledby="company-discard-title"
                  aria-describedby="company-discard-description"
                >
                  <span className="company-confirm-eyebrow">UNSAVED CHANGES</span>
                  <h3 id="company-discard-title">Discard company changes?</h3>
                  <p id="company-discard-description">Your edits and selected logo have not been saved. Keep editing or discard these changes.</p>
                  <div className="company-confirm-actions">
                    <button ref={discardCancelRef} type="button" className="admin-button admin-button-quiet" onClick={() => { discardOpenRef.current = false; setDiscardConfirmOpen(false); }}>Keep editing</button>
                    <button type="button" className="admin-button company-danger-button" onClick={() => { discardOpenRef.current = false; setDiscardConfirmOpen(false); closeDrawer(); }}>Discard changes</button>
                  </div>
                </section>
              </div>
            )}
          </section>
        </div>
      )}

      {pendingDeleteCompany && (
        <div
          className="company-confirm-backdrop"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget && !deleteBusyRef.current) setPendingDeleteCompany(null);
          }}
        >
          <section
            ref={deleteDialogRef}
            tabIndex={-1}
            className="company-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="company-delete-title"
            aria-describedby="company-delete-description"
          >
            <span className="company-confirm-eyebrow">PERMANENT ACTION</span>
            <h3 id="company-delete-title">Delete {pendingDeleteCompany.name}?</h3>
            <p id="company-delete-description">This permanently removes the company profile and its logo. Companies linked to saved sales cannot be deleted; deactivate those companies instead.</p>
            {deleteError && <div className="admin-form-error" role="alert">{deleteError}</div>}
            <div className="company-confirm-actions">
              <button ref={deleteCancelRef} type="button" className="admin-button admin-button-quiet" onClick={() => setPendingDeleteCompany(null)} disabled={deleteBusy}>Cancel</button>
              <button type="button" className="admin-button company-danger-button" onClick={() => void deleteCompany()} disabled={deleteBusy}>
                {deleteBusy ? "Deleting…" : "Delete company"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
