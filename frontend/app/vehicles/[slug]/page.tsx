import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BrandMark } from "../../components/brand-mark";
import { SiteHeader } from "../../components/site-header";
import { VehicleGallery } from "./vehicle-gallery";
import { getInventoryVehicles, getVehicleBySlug, type Vehicle } from "../../lib/data";
import "./vehicle-detail.css";

type PageProps = {
  params: Promise<{ slug: string }>;
};

async function loadVehicle(slug: string) {
  return getVehicleBySlug(slug);
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const vehicle = await loadVehicle(slug);

  if (!vehicle) {
    return {
      title: "Vehicle not found | AutoNation Rwanda",
      robots: { index: false, follow: false },
    };
  }

  return {
    title: vehicle.model_year + " " + vehicle.make + " " + vehicle.model + " | AutoNation Rwanda",
    description:
      "Explore key details for the " + vehicle.model_year + " " + vehicle.make + " " + vehicle.model +
      " and enquire with AutoNation Rwanda in Kigali.",
  };
}

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\/$/, "");
const mediaUrl = (path: string) => path.startsWith("http://") || path.startsWith("https://") ? path : API_BASE + path;

function formatMileage(value?: number | null) {
  if (value == null) return "To be confirmed";
  return new Intl.NumberFormat("en-RW").format(value) + " km";
}

function formatPrice(vehicle: Vehicle) {
  if (vehicle.price_amount == null || vehicle.price_amount === "") return "Price on request";
  const amount = Number(vehicle.price_amount);
  if (!Number.isFinite(amount)) return "Price on request";

  return (vehicle.price_currency || "RWF") + " " + new Intl.NumberFormat("en-RW", {
    maximumFractionDigits: 0,
  }).format(amount);
}

function DetailSpec({ label, value, icon }: { label: string; value: string; icon: string }) {
  return (
    <div className="vehicle-detail-spec">
      <span className="vehicle-detail-spec-icon" aria-hidden="true">{icon}</span>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

function RelatedVehicle({ vehicle }: { vehicle: Vehicle }) {
  return (
    <Link className="vehicle-related-card" href={"/vehicles/" + vehicle.slug}>
      <span className="vehicle-related-image">
        <Image src={mediaUrl(vehicle.image_url)} alt={vehicle.model_year + " " + vehicle.make + " " + vehicle.model} fill sizes="(max-width: 720px) 80vw, 30vw" unoptimized />
      </span>
      <span className="vehicle-related-info">
        <span>{vehicle.model_year} · {vehicle.body_type || "Vehicle"}</span>
        <strong>{vehicle.make} {vehicle.model}</strong>
        <span className="vehicle-related-link">View vehicle <b aria-hidden="true">↗</b></span>
      </span>
    </Link>
  );
}

export default async function VehicleDetailsPage({ params }: PageProps) {
  const { slug } = await params;
  const vehicle = await loadVehicle(slug);

  if (!vehicle) notFound();

  const inventory = await getInventoryVehicles();
  const relatedVehicles = inventory.vehicles
    .filter((item) => item.slug !== vehicle.slug)
    .slice(0, 3);

  const vehicleName = vehicle.model_year + " " + vehicle.make + " " + vehicle.model;
  const encodedVehicleName = encodeURIComponent(vehicleName);
  const enquiryHref = "/?vehicle=" + encodedVehicleName + "#contact";
  const testDriveHref = "/?vehicle=" + encodedVehicleName + "&interest=" +
    encodeURIComponent("Book a test drive") + "#contact";
  const isSample = Boolean(vehicle.is_demo);

  return (
    <main className="vehicle-details-page">
      <SiteHeader />

      <div className="container vehicle-detail-breadcrumbs">
        <Link href="/">Home</Link>
        <span aria-hidden="true">/</span>
        <Link href="/vehicles">Vehicles</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{vehicle.make} {vehicle.model}</span>
      </div>

      <section id="main-content" tabIndex={-1} className="vehicle-detail-main">
        <div className="container vehicle-detail-layout">
          <div className="vehicle-detail-visual-column">
            <VehicleGallery
              vehicleName={vehicleName}
              bodyType={vehicle.body_type}
              modelYear={vehicle.model_year}
              images={vehicle.images}
              coverImageUrl={vehicle.image_url}
            />

            <div className="vehicle-detail-visual-note">
              <span className="vehicle-detail-note-icon" aria-hidden="true">ⓘ</span>
              <p>
                {isSample
                  ? "Illustrative sample listing — not a confirmed vehicle offer."
                  : "Confirm vehicle condition and availability with our team."}
              </p>
            </div>

            <section className="vehicle-detail-spec-section" aria-labelledby="vehicle-specs-title">
              <div className="vehicle-detail-section-heading">
                <span className="eyebrow"><span /> THE DETAILS</span>
                <h2 id="vehicle-specs-title">Know what <em>moves you.</em></h2>
                
              </div>

              <div className="vehicle-detail-spec-grid">
                <DetailSpec label="Model year" value={String(vehicle.model_year)} icon="◷" />
                {vehicle.body_type && <DetailSpec label="Body style" value={vehicle.body_type} icon="◇" />}
                {vehicle.mileage_km != null && <DetailSpec label="Mileage" value={formatMileage(vehicle.mileage_km)} icon="↗" />}
                {vehicle.transmission && <DetailSpec label="Transmission" value={vehicle.transmission} icon="⚙" />}
                {vehicle.fuel_type && <DetailSpec label="Fuel type" value={vehicle.fuel_type} icon="◉" />}
                <DetailSpec label="Make & model" value={vehicle.make + " " + vehicle.model} icon="▣" />
                {vehicle.engine && <DetailSpec label="Engine" value={vehicle.engine} icon="⚙" />}
                {vehicle.drivetrain && <DetailSpec label="Drivetrain" value={vehicle.drivetrain} icon="◇" />}
                {vehicle.seats && <DetailSpec label="Seats" value={String(vehicle.seats)} icon="♙" />}
                {vehicle.doors && <DetailSpec label="Doors" value={String(vehicle.doors)} icon="▣" />}
                {vehicle.exterior_color && <DetailSpec label="Exterior colour" value={vehicle.exterior_color} icon="◉" />}
                {vehicle.interior_color && <DetailSpec label="Interior colour" value={vehicle.interior_color} icon="◉" />}
              </div>
            </section>

            <section className="vehicle-detail-overview">
              <h2>Vehicle overview</h2>
              <p>
                {vehicle.description ||
                  "Contact our team to confirm condition, history and availability."}
              </p>
              {vehicle.features && vehicle.features.length > 0 && (
                <div className="vehicle-detail-feature-list">
                  <h3>FEATURES</h3>
                  <ul>
                    {vehicle.features.map((feature) => <li key={feature}><span>✓</span>{feature}</li>)}
                  </ul>
                </div>
              )}
            </section>
          </div>

          <aside className="vehicle-detail-aside">
            <div className="vehicle-detail-aside-topline">
              <span className={isSample ? "vehicle-detail-status sample" : "vehicle-detail-status"}>
                <i /> {isSample ? "Sample vehicle" : "Listed vehicle"}
              </span>
              <span>REF. {vehicle.slug.slice(0, 12).toUpperCase()}</span>
            </div>

            <div className="vehicle-detail-title">
              <span>{vehicle.model_year} · {vehicle.body_type || "VEHICLE"}</span>
              <h1>{vehicle.make}<strong>{vehicle.model}</strong></h1>
              {vehicle.trim && vehicle.trim !== "Illustrative listing" && <p>{vehicle.trim}</p>}
            </div>

            <div className="vehicle-detail-price">
              <span>PRICE</span>
              <strong>{formatPrice(vehicle)}</strong>
              <p>Final price confirmed by our team.</p>
            </div>

            {(vehicle.mileage_km != null || vehicle.transmission || vehicle.fuel_type) && (
              <div className="vehicle-detail-quickfacts">
                {vehicle.mileage_km != null && <div><span>MILEAGE</span><strong>{formatMileage(vehicle.mileage_km)}</strong></div>}
                {vehicle.transmission && <div><span>TRANSMISSION</span><strong>{vehicle.transmission}</strong></div>}
                {vehicle.fuel_type && <div><span>FUEL</span><strong>{vehicle.fuel_type}</strong></div>}
              </div>
            )}

            <div className="vehicle-detail-actions">
              <a className="button button-primary" href={enquiryHref}>
                Enquire about this vehicle <span aria-hidden="true">↗</span>
              </a>
              <a className="vehicle-detail-secondary-action" href={testDriveHref}>
                Request a test drive <span aria-hidden="true">↗</span>
              </a>
            </div>


            <a className="vehicle-detail-back" href="/vehicles">← Back to all vehicles</a>
          </aside>
        </div>
      </section>

      {relatedVehicles.length > 0 && (
        <section className="vehicle-related-section">
          <div className="container">
            <div className="vehicle-related-heading">
              <div>
                <span className="eyebrow"><span /> KEEP EXPLORING</span>
                <h2>More to <em>discover.</em></h2>
              </div>
              <Link href="/vehicles">View all vehicles <span aria-hidden="true">↗</span></Link>
            </div>
            <div className="vehicle-related-grid">
              {relatedVehicles.map((item) => <RelatedVehicle key={item.id} vehicle={item} />)}
            </div>
          </div>
        </section>
      )}

      <footer className="site-footer">
        <div className="container footer-main">
          <div className="footer-brand-block">
            <BrandMark />
            
          </div>
          <div className="footer-column"><b>EXPLORE</b><a href="/">Home</a><a href="/vehicles">Vehicles</a><a href="/#services">Services</a></div>
          <div className="footer-column"><b>DISCOVER</b><a href="/#financing">Financing</a><a href="/#about">About us</a><a href="/#contact">Contact</a></div>
          <div className="footer-column footer-location"><b>FIND US</b><span>Kigali, Rwanda</span></div>
        </div>
        <div className="container footer-bottom"><span>© {new Date().getFullYear()} AutoNation Rwanda. All rights reserved.</span></div>
      </footer>

      <div className="vehicle-detail-mobile-cta">
        <div><span>PRICE</span><strong>{formatPrice(vehicle)}</strong></div>
        <a className="button button-primary" href={enquiryHref}>Enquire <span aria-hidden="true">↗</span></a>
      </div>
    </main>
  );
}
