import type { Metadata } from "next";
import { SiteHeader } from "../components/site-header";
import { SiteFooter } from "../components/site-footer";
import { InventoryBrowser } from "./inventory-browser";
import { getInventoryVehicles } from "../lib/data";
import "./vehicles.css";
import "../public-experience.css";

export const metadata: Metadata = {
  title: "Vehicles | AutoNation Rwanda",
  description:
    "Explore the AutoNation Rwanda vehicle collection. Search available vehicle listings by model, body style, year, fuel and transmission.",
};

export default async function VehiclesPage() {
  const inventory = await getInventoryVehicles();

  return (
    <>
      <SiteHeader />
      <main className="vehicles-page">
      <section id="main-content" tabIndex={-1} className="vehicles-hero">
        <div className="vehicles-hero-shade" />
        <div className="container vehicles-hero-content">
          <nav className="vehicles-breadcrumbs" aria-label="Breadcrumb">
            <a href="/">Home</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Vehicles</span>
          </nav>

          <div className="vehicles-hero-copy">
            <div className="eyebrow"><span /> THE AUTONATION COLLECTION</div>
            <h1>Find the drive<br /><em>that moves you.</em></h1>
            <p>
              Browse current listings and compare the details that matter.
            </p>
            <a className="button button-primary" href="#inventory">
              Explore the collection <span aria-hidden="true">↓</span>
            </a>
          </div>

        </div>
      </section>

      <InventoryBrowser initialVehicles={inventory.vehicles} initialCount={inventory.count} initialFacets={inventory.facets} />

      <section className="vehicles-assistance" aria-labelledby="vehicles-assistance-title">
        <div className="container vehicles-assistance-inner">
          <div>
            <h2 id="vehicles-assistance-title">Need help choosing?</h2>
          </div>
          <a className="button button-primary" href="/#contact">Talk to our team <span aria-hidden="true">↗</span></a>
        </div>
      </section>

      </main>
      <SiteFooter />
    </>
  );
}
