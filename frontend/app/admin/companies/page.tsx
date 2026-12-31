"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import "./companies.css";
import { AdminNavigation } from "../admin-navigation";

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\/$/, "");
type Company = { id: string; name: string; address: string; contact_number: string; email: string; logo_url: string | null; is_active: boolean };
type Result = { message?: string; companies?: Company[]; company?: Company; authenticated?: boolean; configured?: boolean; email?: string };

export default function AdminCompaniesPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [adminEmail, setAdminEmail] = useState("");
  const [auth, setAuth] = useState<"checking" | "logged-out" | "logged-in" | "unconfigured">("checking");
  const [editing, setEditing] = useState<Company | null>(null);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [contact, setContact] = useState("");
  const [email, setEmail] = useState("");
  const [logo, setLogo] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const response = await fetch(API_BASE + "/api/admin/companies", { credentials: "include", cache: "no-store" });
    const result = await response.json() as Result;
    if (!response.ok) throw new Error(result.message || "Unable to load companies.");
    setCompanies(result.companies || []);
  }, []);

  useEffect(() => {
    let active = true;
    fetch(API_BASE + "/api/admin/auth/session", { credentials: "include", cache: "no-store" })
      .then(async response => ({ ok: response.ok, data: await response.json() as Result }))
      .then(async ({ ok, data }) => {
        if (!active) return;
        if (data.configured === false) { setAuth("unconfigured"); return; }
        if (!ok || !data.authenticated) { setAuth("logged-out"); return; }
        setAdminEmail(data.email || "Administrator");
        setAuth("logged-in");
        try { await load(); } catch (caught) { if (active) setError(caught instanceof Error ? caught.message : "Unable to load companies."); }
      })
      .catch(() => { if (active) setAuth("logged-out"); });
    return () => { active = false; };
  }, [load]);

  function reset() {
    setEditing(null); setName(""); setAddress(""); setContact(""); setEmail(""); setLogo(null); setLogoPreview(""); setError("");
  }
  function edit(company: Company) {
    setEditing(company); setName(company.name); setAddress(company.address); setContact(company.contact_number); setEmail(company.email); setLogo(null); setLogoPreview(company.logo_url || ""); setError("");
    document.getElementById("company-editor")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function chooseLogo(file: File | null) {
    setLogo(file);
    if (logoPreview.startsWith("blob:")) URL.revokeObjectURL(logoPreview);
    setLogoPreview(file ? URL.createObjectURL(file) : editing?.logo_url || "");
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    const form = new FormData();
    if (editing) form.set("id", editing.id);
    form.set("name", name); form.set("address", address); form.set("contact_number", contact); form.set("email", email);
    if (editing) { form.set("is_active", String(editing.is_active)); form.set("logo_url", editing.logo_url || ""); }
    if (logo) form.set("logo", logo);
    try {
      const response = await fetch(API_BASE + "/api/admin/companies", { method: editing ? "PUT" : "POST", credentials: "include", body: form });
      const result = await response.json() as Result;
      if (!response.ok) throw new Error(result.message || "Unable to save company.");
      await load(); reset(); setNotice(result.message || "Company saved.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to save company."); }
    finally { setBusy(false); }
  }
  async function toggle(company: Company) {
    const form = new FormData();
    form.set("id", company.id); form.set("name", company.name); form.set("address", company.address);
    form.set("contact_number", company.contact_number); form.set("email", company.email);
    form.set("logo_url", company.logo_url || ""); form.set("is_active", String(!company.is_active));
    try {
      const response = await fetch(API_BASE + "/api/admin/companies", { method: "PUT", credentials: "include", body: form });
      const result = await response.json() as Result;
      if (!response.ok) throw new Error(result.message || "Unable to update company.");
      await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to update company."); }
  }

  if (auth !== "logged-in") return <main className="companies-gate"><h1>{auth === "checking" ? "Checking administrator access…" : auth === "unconfigured" ? "Admin access needs configuration." : "Administrator sign-in required."}</h1>{auth === "logged-out" && <a href="/admin">Go to admin sign in</a>}</main>;

  return <main id="main-content" className="crm-shell companies-shell" tabIndex={-1}>
    <AdminNavigation active="companies" adminEmail={adminEmail} onSignOut={async () => { await fetch(API_BASE + "/api/admin/auth/logout", { method: "POST", credentials: "include" }); window.location.assign("/admin"); }} />
    <div className="companies-workspace">
      <header className="companies-heading"><div><span>BUSINESS PROFILES</span><h1>Companies</h1><p>Manage the legal business identities used on sale agreements and payment receipts.</p></div><button type="button" onClick={() => { reset(); document.getElementById("company-editor")?.scrollIntoView({ behavior: "smooth" }); }}>+ Add company</button></header>
      {notice && <p className="companies-notice" role="status">{notice}</p>}
      {error && <p className="companies-error" role="alert">{error}</p>}
      <section className="companies-panel" aria-label="Registered companies">
        <div className="companies-panel-heading"><h2>Registered companies</h2><span>{companies.length} total</span></div>
        {companies.length === 0 ? <div className="companies-empty"><strong>No companies added yet</strong><p>Create a company profile before recording a sale.</p></div> : <div className="companies-grid">{companies.map(company => <article className="company-card" key={company.id}>
          <div className="company-card-head">{company.logo_url ? <img src={company.logo_url} alt={company.name + " logo"} /> : <span className="company-logo-fallback">{company.name.slice(0,1).toUpperCase()}</span>}<span className={company.is_active ? "company-active" : "company-inactive"}>{company.is_active ? "Active" : "Inactive"}</span></div>
          <h3>{company.name}</h3><p>{company.address}</p><a href={"tel:" + company.contact_number}>{company.contact_number}</a><a href={"mailto:" + company.email}>{company.email}</a>
          <div className="company-card-actions"><button type="button" onClick={() => edit(company)}>Edit</button><button type="button" onClick={() => void toggle(company)}>{company.is_active ? "Deactivate" : "Activate"}</button></div>
        </article>)}</div>}
      </section>
      <section className="companies-panel companies-editor" id="company-editor">
        <div className="companies-panel-heading"><h2>{editing ? "Edit company" : "Add a company"}</h2>{editing && <button type="button" onClick={reset}>Cancel editing</button>}</div>
        <form onSubmit={save}>
          <label>Company name *<input value={name} onChange={e => setName(e.target.value)} required maxLength={160} placeholder="Enter the registered company name" /></label>
          <label>Business address *<textarea value={address} onChange={e => setAddress(e.target.value)} required maxLength={500} rows={3} placeholder="Enter the company's full business address" /></label>
          <label>Contact number *<input value={contact} onChange={e => setContact(e.target.value)} required maxLength={40} type="tel" placeholder="Enter the company's contact number" /></label>
          <label>Email address *<input value={email} onChange={e => setEmail(e.target.value)} required maxLength={254} type="email" placeholder="Enter the company's official email address" /></label>
          <label className="company-logo-field">Company logo <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e => chooseLogo(e.target.files?.[0] || null)} /><small>Upload JPG, PNG, WebP or AVIF, up to 50 MB.</small></label>
          {logoPreview && <img className="company-logo-preview" src={logoPreview} alt="Company logo preview" />}
          <div className="company-form-actions"><button type="button" onClick={reset} disabled={busy}>Clear</button><button type="submit" disabled={busy}>{busy ? "Saving…" : editing ? "Save company changes" : "Create company"}</button></div>
        </form>
      </section>
    </div>
  </main>;
}
