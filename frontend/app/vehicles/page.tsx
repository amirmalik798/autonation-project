import type { Metadata } from "next";
import { SiteHeader } from "../components/site-header";
import { BrandMark } from "../components/brand-mark";
import { InventoryBrowser } from "./inventory-browser";
import { getInventoryVehicles } from "../lib/data";
import "./vehicles.css";

export const metadata: Metadata = {
  title: "Vehicles | AutoNation Rwanda",
  description:
    "Explore the AutoNation Rwanda vehicle collection. Search available vehicle listings by model, body style, year, fuel and transmission.",
};

export default async function VehiclesPage() {
  const inventory = await getInventoryVehicles();

  return (
    <main className="vehicles-page">
      <SiteHeader />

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
              Explore vehicle options for every kind of journey. Search the collection,
              compare key details and speak with our Kigali team about the right next step.
            </p>
            <a className="button button-primary" href="#inventory">
              Explore the collection <span aria-hidden="true">↓</span>
            </a>
          </div>

          <div className="vehicles-hero-foot">
            <span>YOUR NEXT JOURNEY STARTS HERE</span>
            <span>KIGALI <b>·</b> RWANDA</span>
          </div>
        </div>
      </section>

      <InventoryBrowser initialVehicles={inventory.vehicles} initialCount={inventory.count} />

      <section className="vehicles-assistance">
        <div className="container vehicles-assistance-inner">
          <div>
            <span className="eyebrow"><span /> NEED A LITTLE GUIDANCE?</span>
            <h2>Not sure what fits?<br /><em>Let&apos;s find out.</em></h2>
            <p>Tell us what matters most — space, comfort, capability or everyday driving — and our team can help you explore your options.</p>
          </div>
          <a className="button button-primary" href="/#contact">Talk to our team <span aria-hidden="true">↗</span></a>
        </div>
      </section>

      <footer className="site-footer">
        <div className="container footer-main">
          <div className="footer-brand-block">
            <BrandMark />
            <p>Your automotive journey, with a team ready to help you move forward.</p>
          </div>
          <div className="footer-column"><b>EXPLORE</b><a href="/">Home</a><a href="/vehicles">Vehicles</a><a href="/#services">Services</a></div>
          <div className="footer-column"><b>DISCOVER</b><a href="/#financing">Financing</a><a href="/#about">About us</a><a href="/#contact">Contact</a></div>
          <div className="footer-column footer-location"><b>FIND US</b><span>Kigali, Rwanda</span><span>Official contact details to be confirmed</span></div>
        </div>
        <div className="container footer-bottom"><span>© {new Date().getFullYear()} AutoNation Rwanda. All rights reserved.</span><span>DRIVE INSPIRED <b>·</b> RWANDA</span></div>
      </footer>
    </main>
  );
}
