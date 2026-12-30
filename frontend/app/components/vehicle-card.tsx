import Image from "next/image";
import type { Vehicle } from "../lib/data";

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\/$/, "");
const mediaUrl = (path: string) => path.startsWith("http://") || path.startsWith("https://") ? path : API_BASE + path;

function formatMileage(value?: number | null) {
  return value == null ? null : `${new Intl.NumberFormat("en-RW").format(value)} km`;
}

function formatPrice(vehicle: Vehicle) {
  if (vehicle.price_amount == null || vehicle.price_amount === "") return "Price on request";
  const amount = Number(vehicle.price_amount);
  if (!Number.isFinite(amount)) return "Price on request";
  return (vehicle.price_currency || "RWF") + " " + new Intl.NumberFormat("en-RW", {
    maximumFractionDigits: 0,
  }).format(amount);
}

export function VehicleCard({ vehicle }: { vehicle: Vehicle }) {
  const detailHref = "/vehicles/" + vehicle.slug;
  const name = vehicle.model_year + " " + vehicle.make + " " + vehicle.model;
  const mileage = formatMileage(vehicle.mileage_km);

  return (
    <article className="vehicle-card">
      <a className="vehicle-image-wrap" href={detailHref} aria-label={`View ${name} details`}>
        <Image
          src={mediaUrl(vehicle.image_url)}
          alt={name}
          fill
          sizes="(max-width: 680px) 100vw, (max-width: 1000px) 50vw, 33vw"
          className="vehicle-image"
          unoptimized
        />
        <span className="vehicle-tag">{vehicle.is_demo ? "Sample listing" : "Featured vehicle"}</span>
        <span className="vehicle-image-arrow" aria-hidden="true">↗</span>
      </a>
      <div className="vehicle-info">
        <div className="vehicle-year">
          <span>{vehicle.model_year}</span><i aria-hidden="true">·</i><span>{vehicle.body_type || "Vehicle"}</span>
        </div>
        <h3><a href={detailHref}>{vehicle.make} <strong>{vehicle.model}</strong></a></h3>
        {vehicle.trim && vehicle.trim !== "Illustrative listing" && <p className="vehicle-trim">{vehicle.trim}</p>}
        {(mileage || vehicle.transmission || vehicle.fuel_type) && (
          <div className="vehicle-specs" aria-label="Vehicle specifications">
            {mileage && <span><b aria-hidden="true">◷</b> {mileage}</span>}
            {vehicle.transmission && <span><b aria-hidden="true">⚙</b> {vehicle.transmission}</span>}
            {vehicle.fuel_type && <span><b aria-hidden="true">◉</b> {vehicle.fuel_type}</span>}
          </div>
        )}
        <div className="vehicle-card-bottom">
          <div className="vehicle-card-price">
            <small>PRICE</small>
            <strong>{formatPrice(vehicle)}</strong>
          </div>
          <a href={detailHref} aria-label={`View ${name} details`}>View details <span>↗</span></a>
        </div>
      </div>
    </article>
  );
}
