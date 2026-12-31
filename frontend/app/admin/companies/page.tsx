"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import "../admin.css";
import "./companies.css";
import { AdminNavigation } from "../admin-navigation";

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\/$/, "");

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
  const drawerRef = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setPageError("");
    try {
      const response = await fetch(API_BASE + "/api/admin/companies", {
        credentials: "include",
        cache: "no-store",
      });
      const result = await response.json() as Result;
      if (!response.ok) throw new Error(result.message || "Unable to load companies.");
      setCompanies(result.companies || []);
    } finally {
      setLoading(false);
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

  function clearForm() {
    setEditing(null);
    setName("");
    setAddress("");
    setContact("");
    setEmail("");
    setLogo(null);
    setLogoPreview("");
    setFormError("");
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
    setFormError("");
    setNotice("");
    setDrawerOpen(true);
  }

  const closeDrawer = useCallback(() => {
    if (busy) return;
    setDrawerOpen(false);
    clearForm();
  }, [busy]);

  useEffect(() => {
    if (!drawerOpen) return;
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousBodyOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    const firstField = drawerRef.current?.querySelector<HTMLElement>(
      'input:not([disabled]), textarea:not([disabled]), button:not([disabled])',
    );
    firstField?.focus();

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (!busy) closeDrawer();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(
        drawerRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ) || [],
      ).filter(element =>
        element.getClientRects().length > 0
        && getComputedStyle(element).visibility !== "hidden"
        && !element.closest('[aria-hidden="true"]'),
      );
      if (!focusable.length) return;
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
  }, [drawerOpen, busy, closeDrawer]);

  function chooseLogo(file: File | null) {
    if (file) {
      const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
      if (!allowedTypes.has(file.type)) {
        setFormError("Choose a JPG, PNG, WebP or AVIF image.");
        return;
      }
      if (file.size <= 0 || file.size > 50 * 1024 * 1024) {
        setFormError("The company logo must be no larger than 50 MB.");
        return;
      }
    }
    setFormError("");
    setLogo(file);
    setLogoPreview(file ? URL.createObjectURL(file) : editing?.logo_url || "");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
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
      await load();
      setDrawerOpen(false);
      clearForm();
      setNotice(result.message || (editing ? "Company updated successfully." : "Company created successfully."));
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Unable to save company.");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(company: Company) {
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
      await load();
      setNotice(result.message || (company.is_active ? "Company deactivated." : "Company activated."));
    } catch (caught) {
      setPageError(caught instanceof Error ? caught.message : "Unable to update company.");
    } finally {
      setUpdatingId(null);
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

          <section className="admin-inventory-panel companies-list-panel">
            <div className="admin-panel-heading">
              <div><h2>Registered companies <span>{companies.length.toLocaleString("en-RW")}</span></h2></div>
              <button type="button" className="admin-refresh-button" onClick={() => void load().catch(caught => setPageError(caught instanceof Error ? caught.message : "Unable to load companies."))} disabled={loading}>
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

            {loading && companies.length === 0 ? (
              <div className="admin-list-loading">Loading company profiles…</div>
            ) : visibleCompanies.length === 0 ? (
              <div className="admin-empty-state">
                <span>▣</span>
                <h3>{companies.length === 0 ? "No companies added yet." : "No matching companies."}</h3>
                <p>{companies.length === 0 ? "Create a company profile before recording a sale. Its details and logo will appear on generated agreements and payment receipts." : "Try another search term or change the status filter."}</p>
                {companies.length === 0 && <button type="button" className="admin-button admin-button-primary" onClick={openCreate}>＋ Add your first company</button>}
              </div>
            ) : (
              <div className="admin-company-list">
                {visibleCompanies.map(company => (
                  <article className="admin-company-row" key={company.id}>
                    <div className="admin-company-logo">
                      {company.logo_url
                        ? <img src={company.logo_url} alt={company.name + " logo"} />
                        : <span>{company.name.trim().slice(0, 1).toUpperCase() || "C"}</span>}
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
                      <button type="button" onClick={() => openEdit(company)}>Edit company</button>
                      <button type="button" onClick={() => void toggle(company)} disabled={Boolean(updatingId)} className={company.is_active ? "is-danger" : ""}>
                        {updatingId === company.id ? "Updating…" : company.is_active ? "Deactivate" : "Activate"}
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
            if (event.target === event.currentTarget) closeDrawer();
          }}
        >
          <section
            ref={drawerRef}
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
              <button className="admin-icon-button" type="button" onClick={closeDrawer} disabled={busy} aria-label="Close company editor">×</button>
            </header>

            <form className="company-drawer-form" onSubmit={save}>
              <div className="company-drawer-body">
                <div className="company-form-section-heading">
                  <span>01</span>
                  <div><strong>Company information</strong><small>Enter the official business details used on transaction documents.</small></div>
                </div>

                <div className="company-form-grid">
                  <label className="company-form-full">
                    <span>Company name *</span>
                    <input value={name} onChange={event => setName(event.target.value)} required maxLength={160} autoComplete="organization" placeholder="Enter the registered company name" />
                  </label>
                  <label className="company-form-full">
                    <span>Business address *</span>
                    <textarea value={address} onChange={event => setAddress(event.target.value)} required maxLength={500} rows={3} placeholder="Enter the company's full business address" />
                  </label>
                  <label>
                    <span>Contact number *</span>
                    <input value={contact} onChange={event => setContact(event.target.value)} required maxLength={40} type="tel" autoComplete="tel" placeholder="Enter contact number" />
                  </label>
                  <label>
                    <span>Email address *</span>
                    <input value={email} onChange={event => setEmail(event.target.value)} required maxLength={254} type="email" autoComplete="email" placeholder="Enter official email address" />
                  </label>
                </div>

                <div className="company-form-section-heading company-logo-heading">
                  <span>02</span>
                  <div><strong>Company branding</strong><small>Add the logo that will appear on sale agreements and payment receipts.</small></div>
                </div>

                <label className="company-logo-upload">
                  <span className="company-logo-upload-preview">
                    {logoPreview
                      ? <img src={logoPreview} alt="Company logo preview" />
                      : <span aria-hidden="true">＋</span>}
                  </span>
                  <span className="company-logo-upload-copy">
                    <strong>{logoPreview ? "Change company logo" : "Upload company logo"}</strong>
                    <small>JPG, PNG, WebP or AVIF · maximum 50 MB</small>
                    <em>Choose image</em>
                  </span>
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={event => chooseLogo(event.target.files?.[0] || null)} />
                </label>
                {formError && <div className="admin-form-error" role="alert">{formError}</div>}
              </div>

              <footer className="company-drawer-footer">
                <button className="admin-button admin-button-quiet" type="button" onClick={closeDrawer} disabled={busy}>Cancel</button>
                <button className="admin-button admin-button-primary" type="submit" disabled={busy}>
                  {busy ? "Saving company…" : editing ? "Save changes" : "Create company"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
