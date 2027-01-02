"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { Vehicle, VehicleFacets } from "../lib/data";
import { RecordPagination } from "../components/record-pagination";
import { shouldUnoptimizeVehicleImage, vehicleMediaUrl } from "../lib/media";

type InventoryResponse = {
  vehicles?: Vehicle[];
  count?: number;
  totalPages?: number;
  page?: number;
  pageSize?: number;
  message?: string;
  facets?: VehicleFacets;
};

type Props = {
  initialVehicles: Vehicle[];
  initialCount: number;
  initialFacets: VehicleFacets;
};

function formatMileage(value?: number | null) {
  if (value == null) return "Mileage on request";
  return new Intl.NumberFormat("en-RW").format(value) + " km";
}

function formatPrice(vehicle: Vehicle) {
  if (vehicle.price_amount == null || vehicle.price_amount === "") return "Price on request";
  const amount = Number(vehicle.price_amount);
  if (!Number.isFinite(amount)) return "Price on request";
  return (vehicle.price_currency || "RWF") + " " + new Intl.NumberFormat("en-RW", {
    maximumFractionDigits: 2,
  }).format(amount);
}

function VehicleInventoryCard({ vehicle, index }: { vehicle: Vehicle; index: number }) {
  const name = vehicle.model_year + " " + vehicle.make + " " + vehicle.model;
  const vehicleQuery = encodeURIComponent(name);
  const detailHref = "/vehicles/" + vehicle.slug;
  const imageSrc = vehicleMediaUrl(vehicle.image_url);

  return (
    <article className="inventory-card">
      <a
        className="inventory-card-image"
        href={detailHref}
        aria-label={"View details for " + name}
      >
        <Image
          src={imageSrc}
          alt={name}
          fill
          priority={index < 3}
          sizes="(max-width: 700px) 92vw, (max-width: 1100px) 46vw, 31vw"
          unoptimized={shouldUnoptimizeVehicleImage(imageSrc)}
        />
        <span className={"inventory-badge" + (vehicle.is_demo ? " inventory-badge-demo" : "")}>
          {vehicle.is_demo ? "Sample preview" : "Available"}
        </span>
        <span className="inventory-image-arrow" aria-hidden="true">↗</span>
      </a>

      <div className="inventory-card-content">
        <div className="inventory-card-kicker">
          <span>{vehicle.body_type || "Vehicle"}</span>
          <span>{vehicle.model_year}</span>
        </div>
        <h3><a href={detailHref}>{vehicle.make} <strong>{vehicle.model}</strong></a></h3>
        {vehicle.trim && vehicle.trim !== "Illustrative listing" && (
          <p className="inventory-trim">{vehicle.trim}</p>
        )}

        {(vehicle.mileage_km != null || vehicle.transmission || vehicle.fuel_type) && (
          <div className="inventory-spec-grid">
            {vehicle.mileage_km != null && <div><span className="inventory-spec-icon">◷</span><span>{formatMileage(vehicle.mileage_km)}</span></div>}
            {vehicle.transmission && <div><span className="inventory-spec-icon">⚙</span><span>{vehicle.transmission}</span></div>}
            {vehicle.fuel_type && <div><span className="inventory-spec-icon">◉</span><span>{vehicle.fuel_type}</span></div>}
          </div>
        )}

        <div className="inventory-card-footer">
          <div className="inventory-price">
            <span>PRICE</span>
            <strong>{formatPrice(vehicle)}</strong>
          </div>
          <a href={"/?vehicle=" + vehicleQuery + "#contact"} aria-label={"Enquire about " + name}>
            Enquire <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>
    </article>
  );
}

export function InventoryBrowser({ initialVehicles, initialCount, initialFacets }: Props) {
  const [vehicles, setVehicles] = useState(initialVehicles);
  const [count, setCount] = useState(initialCount);
  const [totalPages, setTotalPages] = useState(Math.max(1, Math.ceil(initialCount / 25)));
  const [facets, setFacets] = useState<VehicleFacets>(initialFacets);
  const [search, setSearch] = useState("");
  const [bodyType, setBodyType] = useState("");
  const [make, setMake] = useState("");
  const [transmission, setTransmission] = useState("");
  const [fuelType, setFuelType] = useState("");
  const [yearFrom, setYearFrom] = useState("");
  const [yearTo, setYearTo] = useState("");
  const [minimumMileage, setMinimumMileage] = useState("");
  const [maximumMileage, setMaximumMileage] = useState("");
  const [sort, setSort] = useState("recently_updated");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [retryVersion, setRetryVersion] = useState(0);
  const firstRender = useRef(true);

  const makes = facets.makes;
  const bodyTypes = facets.bodyTypes;
  const transmissions = facets.transmissions;
  const fuelTypes = facets.fuelTypes;
  const years = facets.years;

  const activeFilterCount = [
    search.trim(),
    bodyType,
    make,
    transmission,
    fuelType,
    yearFrom,
    yearTo,
    minimumMileage,
    maximumMileage,
  ].filter(Boolean).length;

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    setError("");
    const timer = window.setTimeout(async () => {
      const params = new URLSearchParams({
        featured: "false",
        page: String(page),
        limit: "25",
        sort,
      });

      if (search.trim()) params.set("q", search.trim());
      if (bodyType) params.set("bodyType", bodyType);
      if (make) params.set("make", make);
      if (transmission) params.set("transmission", transmission);
      if (fuelType) params.set("fuelType", fuelType);
      if (yearFrom) params.set("yearFrom", yearFrom);
      if (yearTo) params.set("yearTo", yearTo);
      if (minimumMileage) params.set("minMileage", minimumMileage);
      if (maximumMileage) params.set("maxMileage", maximumMileage);

      const apiBase = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\/$/, "");

      try {
        const response = await fetch(apiBase + "/api/vehicles?" + params.toString(), {
          signal: controller.signal,
          cache: "no-store",
        });
        if (controller.signal.aborted) return;
        const payload = (await response.json()) as InventoryResponse;
        if (controller.signal.aborted) return;

        if (!response.ok) {
          throw new Error(payload.message || "We could not load the vehicle collection.");
        }

        const nextVehicles = Array.isArray(payload.vehicles) ? payload.vehicles : [];
        setVehicles(nextVehicles);
        setCount(Number(payload.count || 0));
        setTotalPages(Math.max(1, Number(payload.totalPages) || 1));
        setPage(Math.max(1, Number(payload.page) || page));
        if (payload.facets) setFacets(payload.facets);
      } catch (caught) {
        if (!controller.signal.aborted) {
          setError(caught instanceof Error ? caught.message : "Unable to refresh vehicle listings.");
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }, search.trim() ? 250 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [search, bodyType, make, transmission, fuelType, yearFrom, yearTo, minimumMileage, maximumMileage, sort, page, retryVersion]);

  function clearFilters() {
    setSearch("");
    setBodyType("");
    setMake("");
    setTransmission("");
    setFuelType("");
    setYearFrom("");
    setYearTo("");
    setMinimumMileage("");
    setMaximumMileage("");
    setSort("recently_updated");
    setPage(1);
  }

  function updateFilter<T>(setter: (value: T) => void, value: T) {
    setter(value);
    setPage(1);
  }

  function updateYearFrom(value: string) {
    setYearFrom(value);
    if (value && yearTo && Number(value) > Number(yearTo)) setYearTo("");
    setPage(1);
  }

  function updateYearTo(value: string) {
    setYearTo(value);
    if (value && yearFrom && Number(value) < Number(yearFrom)) setYearFrom("");
    setPage(1);
  }

  function updateMinimumMileage(value: string) {
    if (value && (!/^[0-9]+$/.test(value) || Number(value) > 2_000_000)) return;
    setMinimumMileage(value);
    if (value && maximumMileage && Number(value) > Number(maximumMileage)) setMaximumMileage("");
    setPage(1);
  }

  function updateMaximumMileage(value: string) {
    if (value && (!/^[0-9]+$/.test(value) || Number(value) > 2_000_000)) return;
    setMaximumMileage(value);
    if (value && minimumMileage && Number(value) < Number(minimumMileage)) setMinimumMileage("");
    setPage(1);
  }

  function navigateToPage(nextPage: number) {
    setPage(nextPage);
    document.getElementById("vehicle-results")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <section className="inventory-section" id="inventory">
      <div className="container">
        <div className="inventory-section-heading">
          <div>
            <span className="eyebrow"><span /> EXPLORE THE COLLECTION</span>
            <h2>Find your next <em>favourite.</em></h2>
            
          </div>
        </div>

        <div className="inventory-toolbar">
          <div className="inventory-search-wrap">
            <label className="inventory-search" htmlFor="vehicle-search">
              <span aria-hidden="true">⌕</span>
              <input
                id="vehicle-search"
                type="search"
                value={search}
                onChange={(event) => updateFilter(setSearch, event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && search) {
                    event.preventDefault();
                    updateFilter(setSearch, "");
                  }
                }}
                placeholder="Search vehicles"
                aria-label="Search vehicles by make or model"
                aria-controls="vehicle-results"
              />
              
            </label>
            {search && (
              <button type="button" className="inventory-search-clear" onClick={() => updateFilter(setSearch, "")} aria-label="Clear vehicle search">×</button>
            )}
          </div>

          <button
            type="button"
            className={"inventory-filter-toggle" + (filtersOpen ? " is-open" : "")}
            aria-controls="inventory-filter-options"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <span aria-hidden="true">☷</span>
            Filters
            {activeFilterCount > 0 && <b>{activeFilterCount}</b>}
          </button>

          <label className="inventory-sort">
            <span>Sort by</span>
            <select value={sort} onChange={(event) => updateFilter(setSort, event.target.value)}>
              <option value="recently_updated">Recently updated</option>
              <option value="recently_added">Recently added</option>
              <option value="oldest_added">Oldest added</option>
              <option value="year_desc">Newest model year</option>
              <option value="year_asc">Oldest model year</option>
              <option value="mileage_asc">Lowest mileage</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
            </select>
          </label>
        </div>

        <div className="inventory-category-row">
          <span>BODY STYLE</span>
          <div className="inventory-category-chips">
            <button type="button" className={!bodyType ? "active" : ""} aria-pressed={!bodyType} onClick={() => updateFilter(setBodyType, "")}>All vehicles</button>
            {bodyTypes.map((type) => (
              <button
                type="button"
                key={type}
                className={bodyType === type ? "active" : ""}
                aria-pressed={bodyType === type}
                onClick={() => updateFilter(setBodyType, bodyType === type ? "" : type)}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        <div id="inventory-filter-options" className="inventory-filter-panel" hidden={!filtersOpen}>
            <label>
              <span>Make</span>
              <select value={make} onChange={(event) => updateFilter(setMake, event.target.value)}>
                <option value="">All makes</option>
                {makes.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label>
              <span>Transmission</span>
              <select value={transmission} onChange={(event) => updateFilter(setTransmission, event.target.value)}>
                <option value="">Any transmission</option>
                {transmissions.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label>
              <span>Fuel type</span>
              <select value={fuelType} onChange={(event) => updateFilter(setFuelType, event.target.value)}>
                <option value="">Any fuel type</option>
                {fuelTypes.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label>
              <span>Model year from</span>
              <select value={yearFrom} onChange={(event) => updateYearFrom(event.target.value)}>
                <option value="">Any year</option>
                {years.map((year) => <option key={year} value={year}>{year} and newer</option>)}
              </select>
            </label>
            <label>
              <span>Model year to</span>
              <select value={yearTo} onChange={(event) => updateYearTo(event.target.value)}>
                <option value="">Any year</option>
                {years.map((year) => <option key={year} value={year}>{year} and older</option>)}
              </select>
            </label>
            <label>
              <span>Minimum mileage (km)</span>
              <input type="number" inputMode="numeric" min="0" max="2000000" step="1" value={minimumMileage} onChange={(event) => updateMinimumMileage(event.target.value)} placeholder="No minimum" aria-label="Minimum mileage in kilometres"/>
            </label>
            <label>
              <span>Maximum mileage (km)</span>
              <input type="number" inputMode="numeric" min="0" max="2000000" step="1" value={maximumMileage} onChange={(event) => updateMaximumMileage(event.target.value)} placeholder="No maximum" aria-label="Maximum mileage in kilometres"/>
            </label>
            <button type="button" className="inventory-clear-button" onClick={clearFilters}>Clear all filters</button>
          </div>

        <div className="inventory-results-line" aria-live="polite" aria-atomic="true">
          <p>
            {isLoading ? "Updating the collection…" : "Showing " + vehicles.length + " of " + count + " " + (count === 1 ? "vehicle" : "vehicles")}
          </p>
          {activeFilterCount > 0 && <button type="button" onClick={clearFilters}>Clear filters <span aria-hidden="true">×</span></button>}
        </div>

        {error && vehicles.length > 0 && (
          <div className="inventory-error" role="alert">
            {error} Your previously loaded results are still available.
          </div>
        )}

        {isLoading && vehicles.length === 0 ? (
          <div id="vehicle-results" className="inventory-grid inventory-grid-skeleton" role="status" aria-label="Loading vehicle results" aria-busy="true">
            {Array.from({ length: 6 }, (_, index) => (
              <article className="inventory-card inventory-card-skeleton" key={index} aria-hidden="true">
                <span className="inventory-skeleton-image" />
                <span className="inventory-skeleton-body">
                  <i className="inventory-skeleton-line is-short" />
                  <i className="inventory-skeleton-line is-title" />
                  <i className="inventory-skeleton-line" />
                </span>
              </article>
            ))}
          </div>
        ) : vehicles.length > 0 ? (
          <div id="vehicle-results" className={"inventory-grid" + (isLoading ? " is-refreshing" : "")} aria-busy={isLoading}>
            {vehicles.map((vehicle, index) => <VehicleInventoryCard key={vehicle.id} vehicle={vehicle} index={index} />)}
          </div>
        ) : error ? (
          <div id="vehicle-results" className="inventory-empty inventory-load-error" role="alert">
            <span aria-hidden="true">!</span>
            <h3>We couldn&apos;t load these vehicles.</h3>
            <p>{error}</p>
            <button type="button" className="button button-primary" onClick={() => setRetryVersion((value) => value + 1)}>
              Try again
            </button>
          </div>
        ) : (
          <div id="vehicle-results" className="inventory-empty" aria-live="polite">
            <span aria-hidden="true">⌕</span>
            <h3>No vehicles match those filters.</h3>
            <p>Try another search or clear your filters to see the full collection.</p>
            <button type="button" className="button button-primary" onClick={clearFilters}>Show all vehicles</button>
          </div>
        )}

        {totalPages > 1 && (
          <RecordPagination
            currentPage={page}
            totalPages={totalPages}
            totalRecords={count}
            pageSize={25}
            itemLabel="vehicles"
            isLoading={isLoading}
            ariaLabel="Vehicle catalogue pagination"
            onPageChange={navigateToPage}
          />
        )}

      </div>
    </section>
  );
}
