"use client";

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent, type KeyboardEvent } from "react";
import "./admin.css";
import { AdminNavigation } from "./admin-navigation";
import { RecordPagination } from "../components/record-pagination";
import { amountToWords } from "../lib/money-words";
import { vehicleMediaUrl } from "../lib/media";

type SelectedVehiclePhoto = {
  id: number;
  file: File;
  previewUrl: string;
};

type VehicleImage = {
  id: string;
  image_url: string;
  alt_text?: string | null;
  sort_order?: number;
  is_primary?: boolean;
};

type AdminVehicle = {
  id: string;
  slug: string;
  make: string;
  model: string;
  trim?: string | null;
  vehicle_identifier?: string | null;
  chassis_number?: string | null;
  model_year: number;
  price_amount?: string | number | null;
  price_currency?: string;
  transmission?: string | null;
  fuel_type?: string | null;
  mileage_km?: number | null;
  body_type?: string | null;
  image_url: string;
  is_featured: boolean;
  is_demo: boolean;
  status: "available" | "reserved" | "sold" | "hidden";
  description?: string | null;
  condition?: string;
  engine?: string | null;
  drivetrain?: string | null;
  exterior_color?: string | null;
  interior_color?: string | null;
  seats?: number | null;
  doors?: number | null;
  features?: string[];
  images?: VehicleImage[];
  sale_company_id?: string | null;
  sale_buyer_name?: string | null;
  sale_buyer_phone?: string | null;
  sale_buyer_email?: string | null;
  sale_price_amount?: string | number | null;
  sale_price_words?: string | null;
  sale_price_currency?: string | null;
  sale_date?: string | null;
  has_sale_agreement?: boolean;
  payment_mode?: "paid_in_full" | "installments";
  down_payment_amount?: string | number | null;
  installment_frequency?: "weekly" | "biweekly" | "monthly" | null;
  installment_count?: number | null;
  first_installment_date?: string | null;
  has_installment_payments?: boolean;
  deletion_protected?: boolean;
  down_payment_method?: string | null;
  down_payment_reference?: string | null;
};

type InventoryStats = {
  total: number;
  available: number;
  reserved: number;
  sold: number;
};

type ApiResult = {
  message?: string;
  authenticated?: boolean;
  configured?: boolean;
  email?: string;
  vehicles?: AdminVehicle[];
  count?: number;
  page?: number;
  pages?: number;
  pageSize?: number;
  stats?: InventoryStats;
};

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\/$/, "");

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

function formatPrice(vehicle: AdminVehicle) {
  if (vehicle.price_amount == null || vehicle.price_amount === "") return "Price on request";
  const amount = Number(vehicle.price_amount);
  if (!Number.isFinite(amount)) return "Price on request";
  return (vehicle.price_currency || "RWF") + " " + new Intl.NumberFormat("en-RW", {
    maximumFractionDigits: 2,
  }).format(amount);
}


// Reference-counted document scroll lock shared by the vehicle drawer and
// nested confirmation dialogs. Independent snapshot/restore effects can race
// when both overlays unmount in the same React commit and leave the page locked.
let documentScrollLockCount = 0;
let previousDocumentBodyOverflow: string | null = null;
let previousDocumentRootOverflow: string | null = null;

function acquireDocumentScrollLock() {
  if (typeof document === "undefined" || !document.body || !document.documentElement) {
    return () => undefined;
  }

  if (documentScrollLockCount === 0) {
    previousDocumentBodyOverflow = document.body.style.overflow;
    previousDocumentRootOverflow = document.documentElement.style.overflow;
  }

  documentScrollLockCount += 1;
  document.body.style.overflow = "hidden";
  document.documentElement.style.overflow = "hidden";

  let released = false;
  return () => {
    if (released) return;
    released = true;
    documentScrollLockCount = Math.max(0, documentScrollLockCount - 1);

    if (documentScrollLockCount === 0) {
      document.body.style.overflow = previousDocumentBodyOverflow ?? "";
      document.documentElement.style.overflow = previousDocumentRootOverflow ?? "";
      previousDocumentBodyOverflow = null;
      previousDocumentRootOverflow = null;
    }
  };
}

function AdminConfirmDialog({
  eyebrow,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = "warning",
  busy = false,
  error,
  requiresPassword = false,
  onConfirm,
  onCancel,
}: {
  eyebrow: string;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: "warning" | "danger";
  busy?: boolean;
  error?: string;
  requiresPassword?: boolean;
  onConfirm: (password?: string) => void | Promise<void>;
  onCancel: () => void;
}) {
  const [password, setPassword] = useState("");
  const dialogRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const releaseScrollLock = acquireDocumentScrollLock();

    const initialFocus = requiresPassword
      ? dialogRef.current?.querySelector<HTMLInputElement>("[data-admin-password]")
      : dialogRef.current?.querySelector<HTMLButtonElement>("[data-dialog-cancel]");
    initialFocus?.focus();

    return () => {
      releaseScrollLock();
      if (returnFocus?.isConnected) returnFocus.focus();
    };
  }, [requiresPassword]);

  useEffect(() => {
    const handleGlobalKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      if (!busy) onCancel();
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [busy, onCancel]);

  function handleDialogKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Tab") return;
    const focusable = dialogRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled])");
    if (!focusable?.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      className="admin-confirm-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <section
        ref={dialogRef}
        className={"admin-confirm-dialog is-" + tone}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="admin-confirm-title"
        aria-describedby="admin-confirm-description"
        onKeyDown={handleDialogKeyDown}
      >
        <span className={"admin-confirm-mark is-" + tone} aria-hidden="true">{tone === "danger" ? "!" : "?"}</span>
        <span className="admin-confirm-eyebrow">{eyebrow}</span>
        <h2 id="admin-confirm-title">{title}</h2>
        <p id="admin-confirm-description">{description}</p>
        {requiresPassword && (
          <label className="admin-confirm-password-field">
            <span>Administrator password</span>
            <input
              data-admin-password
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your admin password"
              maxLength={512}
              required
            />
            <small>Confirm your identity before this listing is permanently deleted.</small>
          </label>
        )}
        {error && <div className="admin-confirm-error" role="alert">{error}</div>}
        <div className="admin-confirm-actions">
          <button className="admin-confirm-button is-quiet" type="button" onClick={onCancel} disabled={busy} data-dialog-cancel>{cancelLabel}</button>
          <button className={"admin-confirm-button is-" + tone} type="button" onClick={() => void onConfirm(requiresPassword ? password : undefined)} disabled={busy || (requiresPassword && !password.trim())}>
            {busy ? "Please wait…" : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}

function VehicleEditor({
  vehicle,
  onClose,
  onSaved,
}: {
  vehicle: AdminVehicle | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<AdminVehicle["status"]>(vehicle?.status || "available");
  const [salePaymentMode, setSalePaymentMode] = useState<"paid_in_full" | "installments">(vehicle?.payment_mode || "paid_in_full");
  const [salePriceAmount, setSalePriceAmount] = useState(String(vehicle?.sale_price_amount ?? ""));
  const [salePriceCurrency, setSalePriceCurrency] = useState(vehicle?.sale_price_currency || "RWF");
  const [companies, setCompanies] = useState<Array<{ id: string; name: string; is_active: boolean }>>([]);
  const [saleCompanyId, setSaleCompanyId] = useState(vehicle?.sale_company_id || "");
  const companyTermsLocked = Boolean(vehicle?.sale_company_id && (vehicle.payment_mode === "paid_in_full" || vehicle.has_installment_payments));
  const [selectedPhotos, setSelectedPhotos] = useState<SelectedVehiclePhoto[]>([]);
  const [removedImageIds, setRemovedImageIds] = useState<string[]>([]);
  const [photoError, setPhotoError] = useState("");
  const [photoDropActive, setPhotoDropActive] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);
  const modalRef = useRef<HTMLElement>(null);
  const requestCloseRef = useRef<() => void>(() => undefined);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const photoPreviewUrlsRef = useRef<Set<string>>(new Set());
  const photoIdRef = useRef(0);
  const existingImages = vehicle?.images || [];
  // Older records without gallery rows still have one legacy cover image.
  const existingPhotoCount = vehicle ? Math.max(existingImages.length, 1) : 0;
  const remainingExistingPhotoCount = Math.max(0, existingPhotoCount - removedImageIds.length);
  const photoCountAfterSave = remainingExistingPhotoCount + selectedPhotos.length;
  const photoLimitExceeded = photoCountAfterSave > 10;
  const photoMissing = photoCountAfterSave === 0;

  useEffect(() => {
    let active = true;
    fetch(API_BASE + "/api/admin/companies", { credentials: "include", cache: "no-store" })
      .then(async response => {
        const result = await response.json() as { companies?: Array<{ id: string; name: string; is_active: boolean }> };
        if (!response.ok) throw new Error("Unable to load companies.");
        if (active) {
          const available = (result.companies || []).filter(company => company.is_active);
          setCompanies(available);
          if (available.length === 1) setSaleCompanyId(current => current || available[0].id);
        }
      })
      .catch(() => { if (active) setError("Could not load companies. Add or activate a company before recording a sale."); });
    return () => { active = false; };
  }, []);

  useEffect(() => () => {
    photoPreviewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    photoPreviewUrlsRef.current.clear();
  }, []);

  useEffect(() => {
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const releaseScrollLock = acquireDocumentScrollLock();
    const firstField = modalRef.current?.querySelector<HTMLElement>(
      'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])'
    );
    firstField?.focus();
    return () => {
      releaseScrollLock();
      if (returnFocus?.isConnected) returnFocus.focus();
    };
  }, []);

  function syncPhotoInput(nextPhotos: SelectedVehiclePhoto[]) {
    const input = photoInputRef.current;
    if (!input) return;
    const transfer = new DataTransfer();
    nextPhotos.forEach((photo) => transfer.items.add(photo.file));
    input.files = transfer.files;
  }

  function addPhotoFiles(incoming: File[]) {
    if (!incoming.length) return;

    const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
    const existingKeys = new Set(selectedPhotos.map(({ file }) =>
      [file.name, file.size, file.lastModified, file.type].join("|")
    ));
    const additions: SelectedVehiclePhoto[] = [];
    const issues: string[] = [];

    for (const file of incoming) {
      const key = [file.name, file.size, file.lastModified, file.type].join("|");
      if (existingKeys.has(key)) {
        issues.push(file.name + " is already selected.");
        continue;
      }
      if (!allowedTypes.has(file.type)) {
        issues.push(file.name + " is not a supported image. Choose JPG, PNG, WebP or AVIF.");
        continue;
      }
      if (file.size <= 0 || file.size > 50 * 1024 * 1024) {
        issues.push(file.name + " is larger than the 50 MB per-image limit.");
        continue;
      }
      const maximumNewPhotos = Math.max(0, 10 - remainingExistingPhotoCount);
      if (selectedPhotos.length + additions.length >= maximumNewPhotos) {
        issues.push("A vehicle can have no more than 10 photos in total. Remove existing photos before adding more.");
        break;
      }

      const previewUrl = URL.createObjectURL(file);
      photoPreviewUrlsRef.current.add(previewUrl);
      additions.push({ id: ++photoIdRef.current, file, previewUrl });
      existingKeys.add(key);
    }

    const nextPhotos = [...selectedPhotos, ...additions];
    if (additions.length) {
      setSelectedPhotos(nextPhotos);
      setIsDirty(true);
    }
    // Keep rejected/duplicate picks out of FormData while preserving earlier selections.
    syncPhotoInput(nextPhotos);
    setPhotoError(issues.join(" "));
  }

  function handlePhotoSelection(event: ChangeEvent<HTMLInputElement>) {
    addPhotoFiles(Array.from(event.currentTarget.files || []));
  }

  function handlePhotoDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setPhotoDropActive(false);
    addPhotoFiles(Array.from(event.dataTransfer.files || []));
  }

  function removeSelectedPhoto(photoId: number) {
    const removed = selectedPhotos.find((photo) => photo.id === photoId);
    if (!removed) return;
    URL.revokeObjectURL(removed.previewUrl);
    photoPreviewUrlsRef.current.delete(removed.previewUrl);
    const nextPhotos = selectedPhotos.filter((photo) => photo.id !== photoId);
    setSelectedPhotos(nextPhotos);
    syncPhotoInput(nextPhotos);
    setPhotoError("");
    setIsDirty(true);
  }

  function clearSelectedPhotos() {
    selectedPhotos.forEach((photo) => {
      URL.revokeObjectURL(photo.previewUrl);
      photoPreviewUrlsRef.current.delete(photo.previewUrl);
    });
    setSelectedPhotos([]);
    syncPhotoInput([]);
    setPhotoError("");
    setIsDirty(true);
  }

  function makeSelectedPhotoCover(photoId: number) {
    const selected = selectedPhotos.find((photo) => photo.id === photoId);
    if (!selected || selectedPhotos[0]?.id === photoId) return;
    const nextPhotos = [selected, ...selectedPhotos.filter((photo) => photo.id !== photoId)];
    setSelectedPhotos(nextPhotos);
    syncPhotoInput(nextPhotos);
    setIsDirty(true);
  }

  function requestClose() {
    if (saving) return;
    if (isDirty) {
      setDiscardDialogOpen(true);
      return;
    }
    onClose();
  }

  requestCloseRef.current = requestClose;

  useEffect(() => {
    // The discard confirmation owns Escape while it is open.
    if (discardDialogOpen) return;
    const handleGlobalKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      requestCloseRef.current();
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [discardDialogOpen]);

  function handleModalKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Tab") return;
    const focusable = Array.from(
      modalRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]):not([tabindex="-1"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
      ) || [],
    ).filter((element) =>
      element.getClientRects().length > 0 &&
      getComputedStyle(element).visibility !== "hidden" &&
      !element.closest('[aria-hidden="true"]'),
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
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");

    const formData = new FormData(event.currentTarget);
    const url = vehicle
      ? API_BASE + "/api/admin/vehicles/" + vehicle.id
      : API_BASE + "/api/admin/vehicles";

    try {
      const response = await fetch(url, {
        method: vehicle ? "PUT" : "POST",
        body: formData,
        credentials: "include",
      });
      const result = (await response.json()) as ApiResult;
      if (!response.ok) throw new Error(result.message || "Could not save this vehicle.");

      await onSaved();
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save this vehicle.");
    } finally {
      setSaving(false);
    }
  }

  const installmentTermsLocked = Boolean(vehicle?.has_installment_payments);
  const paidInFullTermsLocked = Boolean(vehicle?.sale_buyer_name && vehicle?.payment_mode === "paid_in_full");
  const saleTermsLocked = installmentTermsLocked || paidInFullTermsLocked;
  const salePriceWords = amountToWords(salePriceAmount, salePriceCurrency);

  return (
    <>
    <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) requestClose();
    }}>
      <section ref={modalRef} className="admin-editor-modal" role="dialog" aria-modal="true" aria-labelledby="admin-editor-title" onKeyDown={handleModalKeyDown}>
        <div className="admin-editor-header">
          <div>
            <h2 id="admin-editor-title">{vehicle ? "Edit vehicle" : "Add a vehicle"}</h2>
                      </div>
          <button className="admin-icon-button" type="button" onClick={requestClose} disabled={saving} aria-label="Close editor">×</button>
        </div>

        <form className="admin-vehicle-form" onSubmit={handleSubmit} onChange={() => setIsDirty(true)}>
          <div className="admin-vehicle-form-scroll">
          <div className="admin-form-section" id="vehicle-identity">
            <div className="admin-form-section-heading">
              <span>01</span><div><strong>Vehicle identity</strong><small>Core identifiers, model details and classification.</small></div>
            </div>
            <div className="admin-form-grid">
              <label><span>Make *</span><input name="make" required maxLength={80} defaultValue={vehicle?.make || ""} placeholder="Enter the vehicle make"/></label>
              <label><span>Model *</span><input name="model" required maxLength={100} defaultValue={vehicle?.model || ""} placeholder="Enter the vehicle model"/></label>
              <label><span>Model year *</span><input name="model_year" type="number" min="1950" max="2100" required defaultValue={vehicle?.model_year || Number(todayInKigali().slice(0, 4))}/></label>
              <label><span>IT # / Number Plate</span><input name="vehicle_identifier" type="text" maxLength={60} autoCapitalize="characters" spellCheck={false} defaultValue={vehicle?.vehicle_identifier || ""} placeholder="Enter the inventory number or registration plate"/></label>
              <label><span>Chassis #</span><input name="chassis_number" type="text" maxLength={80} autoCapitalize="characters" spellCheck={false} defaultValue={vehicle?.chassis_number || ""} placeholder="Enter the chassis number from the vehicle documents"/></label>
              <label><span>Trim / variant</span><input name="trim" maxLength={120} defaultValue={vehicle?.trim === "Illustrative listing" ? "" : vehicle?.trim || ""} placeholder="Enter the trim or model variant"/></label>
              <label><span>Body style</span><select name="body_type" defaultValue={vehicle?.body_type || "SUV"}><option value="">Select body style</option>{["SUV","Sedan","Hatchback","Pickup","Coupe","Van","Wagon","Convertible","Crossover","Other"].map((value) => <option key={value}>{value}</option>)}</select></label>
              <label><span>Condition</span><select name="condition" defaultValue={vehicle?.condition || "used"}><option value="new">New</option><option value="used">Used</option><option value="certified">Certified pre-owned</option></select></label>
            </div>
          </div>

          <div className="admin-form-section" id="vehicle-specifications">
            <div className="admin-form-section-heading">
              <span>02</span><div><strong>Performance & specification</strong><small>Capture verified mechanical and physical details.</small></div>
            </div>
            <div className="admin-form-grid">
              <label><span>Transmission</span><select name="transmission" defaultValue={vehicle?.transmission || ""}><option value="">Select transmission</option><option>Automatic</option><option>Manual</option><option>CVT</option><option>Dual-clutch</option></select></label>
              <label><span>Fuel type</span><select name="fuel_type" defaultValue={vehicle?.fuel_type || ""}><option value="">Select fuel</option><option>Petrol</option><option>Diesel</option><option>Hybrid</option><option>Plug-in hybrid</option><option>Electric</option><option>LPG</option></select></label>
              <label><span>Engine</span><input name="engine" maxLength={80} defaultValue={vehicle?.engine || ""} placeholder="Enter engine capacity and configuration"/></label>
              <label><span>Drivetrain</span><select name="drivetrain" defaultValue={vehicle?.drivetrain || ""}><option value="">Select drivetrain</option><option>FWD</option><option>RWD</option><option>AWD</option><option>4WD</option></select></label>
              <label><span>Mileage (km)</span><input name="mileage_km" type="number" min="0" max="2000000" defaultValue={vehicle?.mileage_km ?? ""} placeholder="Enter the current odometer reading in kilometres"/></label>
              <label><span>Seats</span><input name="seats" type="number" min="1" max="100" defaultValue={vehicle?.seats ?? ""} placeholder="Enter the number of seats"/></label>
              <label><span>Doors</span><input name="doors" type="number" min="1" max="20" defaultValue={vehicle?.doors ?? ""} placeholder="Enter the number of doors"/></label>
              <label><span>Exterior colour</span><input name="exterior_color" maxLength={50} defaultValue={vehicle?.exterior_color || ""} placeholder="Enter the vehicle exterior colour"/></label>
              <label><span>Interior colour</span><input name="interior_color" maxLength={50} defaultValue={vehicle?.interior_color || ""} placeholder="Enter the vehicle interior colour or material"/></label>
            </div>
          </div>

          <div className="admin-form-section" id="vehicle-pricing">
            <div className="admin-form-section-heading">
              <span>03</span><div><strong>Pricing & listing</strong><small>Set the advertised price and inventory availability.</small></div>
            </div>
            <div className="admin-form-grid">
              <label><span>Price amount</span><input name="price_amount" type="number" min="0" step="0.01" defaultValue={vehicle?.price_amount ?? ""} placeholder="Enter the advertised price (leave blank for price on request)"/></label>
              <label><span>Currency</span><select name="price_currency" defaultValue={vehicle?.price_currency || "RWF"}><option>RWF</option><option>USD</option><option>EUR</option><option>GBP</option></select></label>
              <label><span>Listing status</span><select name="status" value={status} onChange={(event) => setStatus(event.target.value as AdminVehicle["status"])}><option value="available">Available</option><option value="reserved">Reserved</option><option value="sold">Sold</option><option value="hidden">Hidden from public</option></select></label>
              <label className="admin-featured-field"><span>Homepage visibility</span><span className="admin-checkbox-row"><input type="checkbox" name="is_featured" defaultChecked={vehicle?.is_featured ?? false}/><span>Feature this vehicle on the homepage</span></span></label>
            </div>

            {status !== "sold" && vehicle?.sale_buyer_name && (
              <p className="admin-sale-archive-note">A previous sale record is safely retained. Select Sold to review or update the buyer, transaction and agreement details.</p>
            )}

            {status === "sold" && (
              <div className="admin-sale-panel">
                <div className="admin-sale-panel-heading">
                  <div><span>SALE COMPLETION</span><strong>Buyer & transaction details</strong><small>These details are private and visible only to authenticated administrators.</small></div>
                  <em>REQUIRED WHEN SOLD</em>
                </div>
                <section className="admin-sale-details-block">
                  <div className="admin-sale-details-heading">
                    <span>01</span>
                    <div>
                      <strong>Seller & buyer information</strong>
                      <small>Identify the company issuing the agreement and record the buyer’s details.</small>
                    </div>
                  </div>
                  <div className="admin-form-grid admin-sale-details-grid">
                    <label className="admin-sale-company-field">
                      <span>Company issuing this sale agreement *</span>
                      <select name={companyTermsLocked ? undefined : "sale_company_id"} value={saleCompanyId} onChange={(event) => setSaleCompanyId(event.target.value)} required disabled={companyTermsLocked}>
                        <option value="">Select the selling company</option>
                        {companies.map(company => <option key={company.id} value={company.id}>{company.name}</option>)}
                      </select>
                      {companyTermsLocked && <input type="hidden" name="sale_company_id" value={saleCompanyId}/>}
                      {companies.length === 0 && <small>No active companies. <a href="/admin/companies" target="_blank" rel="noreferrer">Create a company</a> first.</small>}
                    </label>
                    <label>
                      <span>Buyer full name *</span>
                      <input name="sale_buyer_name" required maxLength={160} autoComplete="name" defaultValue={vehicle?.sale_buyer_name || ""} placeholder="Enter the buyer’s full legal name"/>
                    </label>
                    <label>
                      <span>Buyer contact number *</span>
                      <input name="sale_buyer_phone" type="tel" required maxLength={40} autoComplete="tel" defaultValue={vehicle?.sale_buyer_phone || ""} placeholder="Enter the buyer’s contact number"/>
                    </label>
                    <label>
                      <span>Buyer email address <small>Optional</small></span>
                      <input name="sale_buyer_email" type="email" maxLength={254} autoComplete="email" defaultValue={vehicle?.sale_buyer_email || ""} placeholder="Enter the buyer’s email address"/>
                    </label>
                  </div>
                </section>

                <section className="admin-sale-details-block">
                  <div className="admin-sale-details-heading">
                    <span>02</span>
                    <div>
                      <strong>Sale date & agreed price</strong>
                      <small>Enter the agreed transaction amount and the currency used in the sale agreement.</small>
                    </div>
                  </div>
                  <div className="admin-form-grid admin-sale-details-grid">
                    <label>
                      <span>Date of sale *</span>
                      <input name="sale_date" type="date" required readOnly={saleTermsLocked} defaultValue={vehicle?.sale_date || todayInKigali()}/>
                    </label>
                    <label>
                      <span>Agreed sale price *</span>
                      <input name="sale_price_amount" type="number" min="0.01" step="0.01" required readOnly={saleTermsLocked} value={salePriceAmount} onChange={(event) => setSalePriceAmount(event.target.value)} placeholder="Enter the total agreed sale price"/>
                    </label>
                    <label>
                      <span>Sale price currency *</span>
                      <select name={saleTermsLocked ? undefined : "sale_price_currency"} disabled={saleTermsLocked} value={salePriceCurrency} onChange={(event) => setSalePriceCurrency(event.target.value)}>
                        <option>RWF</option><option>USD</option><option>EUR</option><option>GBP</option>
                      </select>
                      {saleTermsLocked && <input type="hidden" name="sale_price_currency" value={salePriceCurrency}/>}
                    </label>
                    <label className="admin-sale-words-field">
                      <span>Sale price in words</span>
                      <input type="text" value={salePriceWords} placeholder="Generated automatically from the agreed sale price" readOnly aria-label="Sale price in words"/>
                    </label>
                  </div>
                </section>
                <div className="admin-sale-financing">
                  <label className="admin-sale-payment-mode">
                    <span>Payment arrangement *</span>
                    <select name={saleTermsLocked ? undefined : "sale_payment_mode"} value={salePaymentMode} disabled={saleTermsLocked} onChange={(event) => setSalePaymentMode(event.target.value as "paid_in_full" | "installments")}>
                      <option value="paid_in_full">Paid in full</option>
                      <option value="installments">Pay by installments</option>
                    </select>
                    {saleTermsLocked && <input type="hidden" name="sale_payment_mode" value={salePaymentMode}/>} 
                  </label>
                  {paidInFullTermsLocked && <p className="admin-installment-terms-lock">This sale was recorded as paid in full. Its agreed price, currency and sale date are locked to preserve the sales record.</p>}
                  {salePaymentMode === "installments" && (
                    <div className="admin-installment-setup">
                      <div className="admin-installment-setup-heading">
                        <div><span>FINANCED SALE</span><strong>Repayment schedule</strong><small>The total agreed sale price is divided after the down payment. Due dates and balances are tracked automatically.</small></div>
                        <span className="admin-installment-lock">PAYMENT TRACKED</span>
                      </div>
                      <div className="admin-form-grid">
                        <label><span>Down payment amount *</span><input name="sale_down_payment_amount" type="number" min="0" step="0.01" required readOnly={installmentTermsLocked} defaultValue={vehicle?.down_payment_amount ?? "0"} placeholder="Enter the down payment amount"/></label>
                        <label><span>Down payment method *</span><select name={installmentTermsLocked ? undefined : "sale_down_payment_method"} disabled={installmentTermsLocked} defaultValue={vehicle?.down_payment_method || "cash"}><option value="cash">Cash</option><option value="mobile_money">Mobile Money</option><option value="bank_transfer">Bank transfer</option><option value="card">Card</option><option value="cheque">Cheque</option><option value="other">Other</option></select>{installmentTermsLocked && <input type="hidden" name="sale_down_payment_method" value={vehicle?.down_payment_method || "cash"}/>}</label>
                        <label><span>Down payment reference <small>Optional</small></span><input name="sale_down_payment_reference" maxLength={120} readOnly={installmentTermsLocked} defaultValue={vehicle?.down_payment_reference || ""} placeholder="Enter the payment transaction ID or receipt number"/></label>
                        <label><span>Installment frequency *</span><select name={installmentTermsLocked ? undefined : "sale_installment_frequency"} disabled={installmentTermsLocked} defaultValue={vehicle?.installment_frequency || "monthly"}><option value="weekly">Weekly</option><option value="biweekly">Every two weeks</option><option value="monthly">Monthly</option></select>{installmentTermsLocked && <input type="hidden" name="sale_installment_frequency" value={vehicle?.installment_frequency || "monthly"}/>}</label>
                        <label><span>Number of installments *</span><input name="sale_installment_count" type="number" min="1" max="120" step="1" required readOnly={installmentTermsLocked} defaultValue={vehicle?.installment_count ?? 12}/></label>
                        <label><span>First installment due *</span><input name="sale_first_installment_date" type="date" min={vehicle?.sale_date || undefined} required readOnly={installmentTermsLocked} defaultValue={vehicle?.first_installment_date || vehicle?.sale_date || todayInKigali()}/></label>
                      </div>
                      <p className="admin-installment-explainer">The system creates each due date, records the down payment, accepts partial payments and automatically applies later payments to the oldest outstanding installment. Overdue balances are highlighted in the Installment tracking workspace.</p>
                      {installmentTermsLocked && <p className="admin-installment-terms-lock">Payment history exists. The sale date, agreed price, down payment and repayment schedule are read-only to preserve the account ledger. Record all further collections in Installment tracking.</p>}
                    </div>
                  )}
                </div>
                <section className="admin-sale-document-block admin-agreement-field">
                  <div className="admin-sale-details-heading">
                    <span>03</span>
                    <div>
                      <strong>Sale agreement document</strong>
                      <small>Generated from the saved sale and vehicle details.</small>
                    </div>
                  </div>
                  {vehicle?.has_sale_agreement ? (
                    <a className="admin-agreement-current" href={API_BASE + "/api/admin/vehicles/" + vehicle.id + "/sale-agreement"} target="_blank" rel="noreferrer">Download generated sale agreement PDF ↗</a>
                  ) : (
                    <p className="admin-sale-privacy-note">The agreement will be generated automatically when you save this vehicle as Sold. For financed sales, the PDF includes the complete saved instalment schedule and signature sections.</p>
                  )}
                  <p className="admin-sale-privacy-note">Only authenticated administrators can generate or download this private document. Confirm the parties’ legal details and signatures before execution.</p>
                </section>
              </div>
            )}
          </div>

          <div className="admin-form-section" id="vehicle-description">
            <div className="admin-form-section-heading">
              <span>04</span><div><strong>Description & highlights</strong><small>Help customers understand the vehicle’s condition and value.</small></div>
            </div>
            <label className="admin-full-field"><span>Vehicle description</span><textarea name="description" rows={4} maxLength={5000} defaultValue={vehicle?.description || ""} placeholder="Describe the vehicle’s actual condition, history and included equipment"/></label>
            <label className="admin-full-field"><span>Key features <small>One per line · max 30.</small></span><textarea name="features" rows={5} maxLength={4000} defaultValue={(vehicle?.features || []).join("\n")} placeholder="Enter each actual vehicle feature on a separate line"/></label>
          </div>

          <div className="admin-form-section" id="vehicle-gallery">
            <div className="admin-form-section-heading">
              <span>05</span><div><strong>Vehicle photo gallery *</strong><small>Required · 1–10 photos · JPG, PNG, WebP or AVIF · 50 MB max each.</small></div>
            </div>
            {existingImages.length > 0 && (
              <div className="admin-existing-gallery">
                {existingImages.map((image, index) => (
                  <label className="admin-existing-photo" key={image.id}>
                    <img src={vehicleMediaUrl(image.image_url)} alt={image.alt_text || "Vehicle photo " + (index + 1)}/>
                    <span><input
                      type="checkbox"
                      name="removeImageIds"
                      value={image.id}
                      checked={removedImageIds.includes(image.id)}
                      onChange={(event) => {
                        const checked = event.currentTarget.checked;
                        setRemovedImageIds((current) => checked
                          ? [...current, image.id]
                          : current.filter((id) => id !== image.id));
                        setIsDirty(true);
                        setPhotoError("");
                      }}
                    /> Remove</span>
                    <span><input type="radio" name="primaryImageId" value={image.id} defaultChecked={image.is_primary}/> Cover photo</span>
                  </label>
                ))}
              </div>
            )}
            <div
              className={"admin-upload-zone" + (photoDropActive ? " is-drag-active" : "")}
              onDragOver={(event) => {
                event.preventDefault();
                setPhotoDropActive(true);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setPhotoDropActive(false);
                }
              }}
              onDrop={handlePhotoDrop}
            >
              <input
                ref={photoInputRef}
                className="admin-upload-input"
                type="file"
                name="images"
                accept="image/jpeg,image/png,image/webp,image/avif"
                multiple
                tabIndex={-1}
                aria-hidden="true"
                onChange={handlePhotoSelection}
              />
              <span className="admin-upload-icon" aria-hidden="true">＋</span>
              <strong>{vehicle ? "Add more photos" : "Choose vehicle photos"}</strong>
              <small>Browse or drop images here · JPG, PNG, WebP or AVIF · up to 50 MB each</small>
              <button
                className="admin-upload-trigger"
                type="button"
                onClick={() => photoInputRef.current?.click()}
              >
                Browse photos
              </button>
              <span className="admin-upload-limit">{photoCountAfterSave}/10 photos after save{photoMissing ? " · add at least one photo" : ""}</span>
            </div>

            {photoError && <p className="admin-photo-error" role="alert">{photoError}</p>}
            {photoLimitExceeded && (
              <p className="admin-photo-error" role="alert">
                A vehicle can have no more than 10 photos. Remove existing photos or remove newly selected photos before saving.
              </p>
            )}

            {selectedPhotos.length > 0 && (
              <div className="admin-photo-preview-panel" aria-label="Selected vehicle photo previews">
                <div className="admin-photo-preview-heading">
                  <div>
                    <strong>Selected photos</strong>
                    <span>{selectedPhotos.length} image{selectedPhotos.length === 1 ? "" : "s"} ready to upload</span>
                  </div>
                  <button type="button" onClick={clearSelectedPhotos}>Remove all</button>
                </div>
                <div className="admin-photo-preview-grid" aria-live="polite">
                  {selectedPhotos.map((photo, index) => (
                    <article className="admin-photo-preview-card" key={photo.id}>
                      <div className="admin-photo-preview-image">
                        <img src={photo.previewUrl} alt={"Preview of " + photo.file.name}/>
                        {index === 0 && !vehicle && <span className="admin-photo-cover-badge">Cover photo</span>}
                        <span className="admin-photo-index">{String(index + 1).padStart(2, "0")}</span>
                        <button
                          type="button"
                          className="admin-photo-remove"
                          aria-label={"Remove " + photo.file.name}
                          title="Remove photo"
                          onClick={() => removeSelectedPhoto(photo.id)}
                        >×</button>
                      </div>
                      <div className="admin-photo-preview-meta">
                        <strong title={photo.file.name}>{photo.file.name}</strong>
                        <span>{(photo.file.size / (1024 * 1024)).toFixed(2)} MB · {photo.file.type.replace("image/", "").toUpperCase()}</span>
                        {!vehicle && index > 0 && (
                          <button type="button" onClick={() => makeSelectedPhotoCover(photo.id)}>
                            Make cover photo
                          </button>
                        )}
                        {!vehicle && index === 0 && <small>First image is used as the listing cover.</small>}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </div>

            {error && <div className="admin-form-error" role="alert">{error}</div>}
          </div>
          <div className="admin-editor-actions">
            <button className="admin-button admin-button-quiet" type="button" onClick={requestClose} disabled={saving}>Cancel</button>
            <button className="admin-button admin-button-primary" type="submit" disabled={saving || photoLimitExceeded || photoMissing}>
              {saving ? "Saving vehicle…" : vehicle ? "Save changes" : "Create vehicle"} <span aria-hidden="true">↗</span>
            </button>
          </div>
        </form>
      </section>
    </div>
    {discardDialogOpen && <AdminConfirmDialog
      eyebrow="UNSAVED CHANGES"
      title="Discard this vehicle record?"
      description="Your changes have not been saved. Discard them and close the editor, or return to keep working on this listing."
      confirmLabel="Discard changes"
      cancelLabel="Keep editing"
      tone="warning"
      onCancel={() => setDiscardDialogOpen(false)}
      onConfirm={() => { setDiscardDialogOpen(false); onClose(); }}
    />}
    </>
  );
}

export default function AdminPage() {
  const [authState, setAuthState] = useState<"checking" | "logged-out" | "logged-in" | "unconfigured">("checking");
  const [adminEmail, setAdminEmail] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [vehicles, setVehicles] = useState<AdminVehicle[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<InventoryStats>({ total: 0, available: 0, reserved: 0, sold: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("recently_updated");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<AdminVehicle | null>(null);
  const [pendingDeleteVehicle, setPendingDeleteVehicle] = useState<AdminVehicle | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const inventoryRequestRef = useRef(0);
  const appliedInventoryFiltersRef = useRef({ search: "", status: "all", sort: "recently_updated" });

  async function loadVehicles(nextPage = page, searchTerm = search, status = statusFilter, sort = sortOrder) {
    const requestId = ++inventoryRequestRef.current;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(nextPage), sort });
    if (searchTerm.trim()) params.set("q", searchTerm.trim());
    if (status !== "all") params.set("status", status);

    try {
      const response = await fetch(API_BASE + "/api/admin/vehicles?" + params.toString(), {
        credentials: "include",
        cache: "no-store",
      });
      const result = (await response.json()) as ApiResult;
      if (requestId !== inventoryRequestRef.current) return;
      if (!response.ok) throw new Error(result.message || "Unable to load inventory.");
      setVehicles(result.vehicles || []);
      setPage(result.page || nextPage);
      setPages(result.pages || 1);
      setTotal(result.count || 0);
      setStats(result.stats || { total: 0, available: 0, reserved: 0, sold: 0 });
    } catch (caught) {
      if (requestId === inventoryRequestRef.current) {
        setError(caught instanceof Error ? caught.message : "Unable to load inventory.");
      }
    } finally {
      if (requestId === inventoryRequestRef.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (authState !== "logged-in") return;
    const previous = appliedInventoryFiltersRef.current;
    if (previous.search === search && previous.status === statusFilter && previous.sort === sortOrder) return;
    appliedInventoryFiltersRef.current = { search, status: statusFilter, sort: sortOrder };
    const timeout = window.setTimeout(() => {
      void loadVehicles(1, search, statusFilter, sortOrder);
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [search, statusFilter, sortOrder, authState]);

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
        void loadVehicles(1, "", "all");
      } else {
        setAuthState("logged-out");
      }
    }).catch(() => {
      if (active) {
        setAuthState("logged-out");
        setLoginError("Could not connect to the administration service. Check that the backend is running.");
      }
    });
    return () => { active = false; };
  }, []);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginBusy(true);
    setLoginError("");
    try {
      const response = await fetch(API_BASE + "/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const result = (await response.json()) as ApiResult;
      if (!response.ok) throw new Error(result.message || "Sign in failed.");
      setAdminEmail(result.email || loginEmail);
      setLoginPassword("");
      setAuthState("logged-in");
      await loadVehicles(1, "", "all");
    } catch (caught) {
      setLoginError(caught instanceof Error ? caught.message : "Sign in failed.");
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleLogout() {
    await fetch(API_BASE + "/api/admin/auth/logout", {
      method: "POST",
      credentials: "include",
    }).catch(() => undefined);
    setVehicles([]);
    setAuthState("logged-out");
  }

  function removeVehicle(vehicle: AdminVehicle) {
    setDeleteError("");
    setPendingDeleteVehicle(vehicle);
  }

  async function confirmRemoveVehicle(password: string) {
    const vehicle = pendingDeleteVehicle;
    if (!vehicle || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError("");
    try {
      const response = await fetch(API_BASE + "/api/admin/vehicles/" + vehicle.id, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ password }),
      });
      const result = (await response.json()) as ApiResult;
      if (!response.ok) throw new Error(result.message || "Could not delete vehicle.");
      setPendingDeleteVehicle(null);
      await loadVehicles();
    } catch (caught) {
      setDeleteError(caught instanceof Error ? caught.message : "Could not delete vehicle.");
    } finally {
      setDeleteBusy(false);
    }
  }



  if (authState === "checking") {
    return <main id="main-content" className="admin-gate" tabIndex={-1}><div className="admin-gate-card"><span className="admin-brand-mark">AN<span>.</span></span><p>SECURE ADMINISTRATION</p><h1>Preparing your workspace…</h1></div></main>;
  }

  if (authState === "unconfigured") {
    return (
      <main id="main-content" className="admin-gate" tabIndex={-1}>
        <div className="admin-gate-card admin-setup-card">
          <span className="admin-brand-mark">AN<span>.</span></span>
          <p>SECURE ADMINISTRATION</p>
          <h1>Admin access needs configuration.</h1>
          <span className="admin-gate-copy">Set these backend environment variables, then restart the service.</span>
          <pre>ADMIN_EMAIL=admin@your-company.rw{"\n"}ADMIN_PASSWORD=use-a-long-unique-password{"\n"}ADMIN_SESSION_SECRET=at-least-32-random-characters</pre>
          <span className="admin-gate-copy">Keep real credentials private. Never commit them to GitHub.</span>
        </div>
      </main>
    );
  }

  if (authState === "logged-out") {
    return (
      <main id="main-content" className="admin-gate" tabIndex={-1}>
        <div className="admin-login-layout">
          <div className="admin-login-brand-panel">
            <span className="admin-brand-mark">AN<span>.</span></span>
            <h1>Manage your<br/><em>inventory.</em></h1>
          </div>
          <form className="admin-login-card" onSubmit={handleLogin}>
            <h2>Admin sign in</h2>
            <label><span>Email address</span><input type="email" autoComplete="username" value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} required placeholder="admin@your-company.rw"/></label>
            <label><span>Password</span><input type="password" autoComplete="current-password" value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} required placeholder="Enter your password"/></label>
            {loginError && <div className="admin-form-error" role="alert">{loginError}</div>}
            <button className="admin-button admin-button-primary" type="submit" disabled={loginBusy}>{loginBusy ? "Signing in…" : "Sign in securely"} <span>↗</span></button>
            <a className="admin-back-link" href="/">← Return to public website</a>
          </form>
        </div>
      </main>
    );
  }

  return (
    <>
    <main id="main-content" className="admin-shell" tabIndex={-1}>
      <AdminNavigation active="inventory" adminEmail={adminEmail} onSignOut={handleLogout} disabled={editorOpen || Boolean(pendingDeleteVehicle)}/>

      <section className="admin-main">
        <header className="admin-topbar">
          <a href="/" target="_blank" rel="noreferrer">Open website <span>↗</span></a>
        </header>

        <div id="main-content" tabIndex={-1} className="admin-content">
          <div className="admin-page-heading">
            <div>
              <h1>Vehicle inventory</h1>
              <p>Manage vehicle listings, specifications, images and completed sale details.</p>
            </div>
            <button type="button" className="admin-button admin-button-primary" onClick={() => { setEditingVehicle(null); setEditorOpen(true); }}>＋ Add vehicle</button>
          </div>

          <section className="admin-stats-grid admin-inventory-stats" aria-label="Vehicle inventory overview">
            <article className="admin-stat-card admin-stat-total">
              <div className="admin-stat-top"><span>TOTAL LISTINGS</span><i aria-hidden="true">▦</i></div>
              <strong>{stats.total.toLocaleString("en-RW")}</strong>
            </article>
            <article className="admin-stat-card admin-stat-available">
              <div className="admin-stat-top"><span>AVAILABLE</span><i aria-hidden="true">●</i></div>
              <strong>{stats.available.toLocaleString("en-RW")}</strong>
            </article>
            <article className="admin-stat-card admin-stat-reserved">
              <div className="admin-stat-top"><span>RESERVED</span><i aria-hidden="true">◷</i></div>
              <strong>{stats.reserved.toLocaleString("en-RW")}</strong>
            </article>
            <article className="admin-stat-card admin-stat-sold">
              <div className="admin-stat-top"><span>SOLD</span><i aria-hidden="true">✓</i></div>
              <strong>{stats.sold.toLocaleString("en-RW")}</strong>
            </article>
          </section>

          <section className="admin-inventory-panel">
            <div className="admin-panel-heading">
              <div><h2>Vehicles</h2></div>
              <button type="button" className="admin-refresh-button" onClick={() => void loadVehicles()} disabled={loading}>↻ Refresh</button>
            </div>

            <div className="admin-list-toolbar">
              <label className="admin-list-search"><span>⌕</span><input type="search" value={search} onChange={(event) => { inventoryRequestRef.current += 1; setPage(1); setLoading(true); setSearch(event.target.value); }} placeholder="Search make, model, plate or chassis #" aria-label="Search vehicle inventory" autoComplete="off"/></label>
              <select value={statusFilter} onChange={(event) => { inventoryRequestRef.current += 1; setPage(1); setLoading(true); setStatusFilter(event.target.value); }} aria-label="Filter by vehicle status">
                <option value="all">All statuses</option><option value="available">Available</option><option value="reserved">Reserved</option><option value="sold">Sold</option><option value="hidden">Hidden</option>
              </select>
              <select value={sortOrder} onChange={(event) => { inventoryRequestRef.current += 1; setPage(1); setLoading(true); setSortOrder(event.target.value); }} aria-label="Sort vehicle inventory">
                <option value="recently_updated">Recently updated</option><option value="recently_added">Recently added</option><option value="oldest_added">Oldest added</option><option value="year_desc">Newest model year</option><option value="year_asc">Oldest model year</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option><option value="make_asc">Make: A–Z</option>
              </select>
            </div>

            {error && <div className="admin-form-error admin-list-error" role="alert">{error}</div>}

            {loading ? (
              <div className="admin-list-loading">Loading inventory…</div>
            ) : vehicles.length === 0 ? (
              <div className="admin-empty-state"><span>▦</span><h3>No vehicles found.</h3><p>Add a vehicle or adjust your filters.</p><button type="button" className="admin-button admin-button-primary" onClick={() => { setEditingVehicle(null); setEditorOpen(true); }}>Add your first vehicle</button></div>
            ) : (
              <div className="admin-vehicle-list">
                {vehicles.map((vehicle) => (
                  <article className="admin-vehicle-row" key={vehicle.id}>
                    <div className="admin-vehicle-photo">
                      {vehicle.image_url ? <img src={vehicleMediaUrl(vehicle.image_url)} alt={vehicle.make + " " + vehicle.model}/> : <span>AN.</span>}
                      {vehicle.is_demo && <small>SAMPLE</small>}
                    </div>
                    <div className="admin-vehicle-primary">
                      <span>{vehicle.model_year} · {vehicle.body_type || "Vehicle"} · {vehicle.condition || "Used"}</span>
                      <h3>{vehicle.make} {vehicle.model}</h3>
                      {vehicle.trim && <p>{vehicle.trim}</p>}
                      <div className={"admin-vehicle-identifier-line" + (vehicle.vehicle_identifier ? " has-value" : " is-empty")}>
                        <span>IT # / PLATE</span>
                        <strong>{vehicle.vehicle_identifier || "Not recorded"}</strong>
                      </div>
                      {vehicle.chassis_number && <div className="admin-vehicle-identifier-line has-value"><span>CHASSIS #</span><strong>{vehicle.chassis_number}</strong></div>}
                      <div className="admin-vehicle-tags">
                        {vehicle.transmission && <span>{vehicle.transmission}</span>}
                        {vehicle.fuel_type && <span>{vehicle.fuel_type}</span>}
                        <span>{vehicle.images?.length || 1} photo{(vehicle.images?.length || 1) === 1 ? "" : "s"}</span>
                      </div>
                    </div>
                    <div className="admin-vehicle-price"><small>LISTING PRICE</small><strong>{formatPrice(vehicle)}</strong><span className={"admin-status status-" + vehicle.status}>{vehicle.status}</span></div>
                    <div className="admin-vehicle-actions">
                      <button type="button" onClick={() => { setEditingVehicle(vehicle); setEditorOpen(true); }}>Edit listing</button>
                      <button
                        type="button"
                        className="is-danger"
                        onClick={() => void removeVehicle(vehicle)}
                        disabled={Boolean(vehicle.deletion_protected)}
                        title={vehicle.deletion_protected ? "Sold vehicles and vehicles with installment records cannot be deleted." : "Delete vehicle"}
                      >
                        {vehicle.deletion_protected ? "Protected" : "Delete"}
                      </button>
                      {vehicle.deletion_protected && <small className="admin-vehicle-protected-note">Sold or installment record — deletion disabled</small>}
                    </div>
                  </article>
                ))}
              </div>
            )}
            <RecordPagination
              currentPage={page}
              totalPages={pages}
              totalRecords={total}
              pageSize={25}
              itemLabel="vehicles"
              isLoading={loading}
              ariaLabel="Vehicle inventory pagination"
              onPageChange={(nextPage) => void loadVehicles(nextPage, search, statusFilter, sortOrder)}
            />
          </section>

        </div>
      </section>

      {editorOpen && <VehicleEditor vehicle={editingVehicle} onClose={() => setEditorOpen(false)} onSaved={() => loadVehicles(1)}/>}
      {pendingDeleteVehicle && <AdminConfirmDialog
        eyebrow="PERMANENT ACTION"
        title="Delete vehicle listing?"
        description={"Delete " + pendingDeleteVehicle.model_year + " " + pendingDeleteVehicle.make + " " + pendingDeleteVehicle.model + "? This permanently removes the listing and its uploaded vehicle photos. This action cannot be undone."}
        confirmLabel="Delete vehicle"
        cancelLabel="Keep vehicle"
        tone="danger"
        requiresPassword
        busy={deleteBusy}
        error={deleteError}
        onCancel={() => { if (!deleteBusy) { setPendingDeleteVehicle(null); setDeleteError(""); } }}
        onConfirm={(password) => confirmRemoveVehicle(password || "")}
      />}
    </main>
    </>
  );
}
