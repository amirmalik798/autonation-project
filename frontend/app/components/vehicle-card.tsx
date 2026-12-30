import Image from "next/image";
import type { Vehicle } from "../lib/data";

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\/$/, "");
const mediaUrl = (path: string) => path.startsWith("http://") || path.startsWith("https://") ? path : API_BASE + path;

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\/$/, "");
const mediaUrl = (path: string) => path.startsWith("http://") || path.startsWith("https://") ? path : API_BASE + path;

function formatMileage(value?: number | null) {
  return value == null ? "Mileage on request" : `${new Intl.NumberFormat("en-US").format(value)} km`;
}

export function VehicleCard({ vehicle }: { vehicle: Vehicle }) {
  const detailHref = "/vehicles/" + vehicle.slug;

  return (
    <article className="vehicle-card">
      <a className="vehicle-image-wrap" href={detailHref} aria-label={`View ${vehicle.make} ${vehicle.model} details`}>
        <Image
          src={mediaUrl(vehicle.image_url)}
          alt={`${vehicle.model_year} ${vehicle.make} ${vehicle.model}`}
          fill
          sizes="(max-width: 680px) 88vw, (max-width: 1000px) 45vw, 30vw"
          className="vehicle-image"
          unoptimized
        />
        <span className="vehicle-tag">{vehicle.is_demo ? "Sample listing" : "Featured"}</span>
        <span className="vehicle-image-arrow" aria-hidden="true">↗</span>
      </a>
      <div className="vehicle-info">
        <div className="vehicle-year">{vehicle.model_year} <span>·</span> {vehicle.body_type || "Vehicle"}</div>
        <h3>{vehicle.make} {vehicle.model}</h3>
        <div className="vehicle-specs">
          <span><b>◷</b> {formatMileage(vehicle.mileage_km)}</span>
          <span><b>⚙</b> {vehicle.transmission || "Transmission on request"}</span>
          <span><b>◉</b> {vehicle.fuel_type || "Fuel on request"}</span>
        </div>
        <div className="vehicle-card-bottom">
          <span className="price-on-request">Price on request</span>
          <a href={detailHref} aria-label={`View ${vehicle.make} ${vehicle.model} details`}>View details <span>↗</span></a>
        </div>
      </div>
    </article>
  );
}
