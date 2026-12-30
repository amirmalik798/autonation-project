import { SiteHeader } from "./components/site-header";
import { BrandMark } from "./components/brand-mark";
import { VehicleCard } from "./components/vehicle-card";
import { InquiryForm } from "./components/inquiry-form";
import { getFeaturedVehicles } from "./lib/data";

const services = [
  {
    number: "01",
    icon: "↗",
    title: "Find your next vehicle",
    description: "Explore vehicle options and get guidance to find the right fit for your needs and lifestyle.",
    link: "Explore vehicles",
    href: "#vehicles",
  },
  {
    number: "02",
    icon: "⌁",
    title: "Care that keeps you moving",
    description: "Make vehicle care easier with servicing and maintenance enquiries tailored to your vehicle.",
    link: "Explore services",
    href: "#services",
  },
  {
    number: "03",
    icon: "◇",
    title: "The right parts, made simple",
    description: "Tell us what you need and enquire about genuine parts and compatible vehicle components.",
    link: "Ask about parts",
    href: "#contact",
  },
  {
    number: "04",
    icon: "＋",
    title: "Explore your finance options",
    description: "Start a conversation about vehicle financing and the options that may suit your situation.",
    link: "Learn about financing",
    href: "#financing",
  },
];

const benefits = [
  { icon: "◎", title: "A local point of contact", text: "Connect with a team based in Rwanda for your automotive enquiries." },
  { icon: "◇", title: "Support beyond the sale", text: "Explore vehicle care, parts and ongoing support in one place." },
  { icon: "↗", title: "A clear way forward", text: "Get practical guidance and a direct response to your enquiry." },
];

export default async function HomePage() {
  const vehicles = await getFeaturedVehicles();

  return (
    <main id="home">
      <SiteHeader />

      <section id="main-content" tabIndex={-1} className="hero-section">
        <div className="hero-backdrop" />
        <div className="container hero-content">
          <div className="eyebrow hero-eyebrow"><span /> YOUR JOURNEY. OUR DRIVE.</div>
          <h1>Move forward.<br /><em>Drive inspired.</em></h1>
          <p className="hero-description">
            More than a vehicle. A better way to move. Discover automotive solutions shaped around the way Rwanda moves.
          </p>
          <div className="hero-actions">
            <a className="button button-primary" href="#vehicles">Explore vehicles <span>↗</span></a>
            <a className="button button-ghost" href="#contact">Talk to our team <span>↗</span></a>
          </div>
          <div className="hero-caption"><span className="caption-line" /> AUTOMOTIVE, MADE PERSONAL <span className="caption-separator">/</span> KIGALI, RWANDA</div>
        </div>
        <div className="hero-scroll" aria-hidden="true"><span /> SCROLL TO DISCOVER</div>
        <div className="hero-index"><b>01</b><span /> 04</div>
      </section>

      <section className="intro-strip" aria-label="AutoNation services">
        <div className="container intro-strip-inner">
          <p>YOUR AUTOMOTIVE JOURNEY, ALL IN ONE PLACE</p>
          <div><span>VEHICLES</span><i /> <span>SERVICES</span><i /> <span>PARTS</span><i /> <span>FINANCING</span></div>
        </div>
      </section>

      <section className="section vehicles-section" id="vehicles">
        <div className="container">
          <div className="section-heading heading-row">
            <div>
              <div className="eyebrow"><span /> FIND YOUR NEXT DRIVE</div>
              <h2>Made for the road <em>ahead.</em></h2>
              <p className="section-lead">Explore a selection of vehicles and speak with our team about the right one for you.</p>
            </div>
            <a href="#contact" className="text-link desktop-only">Ask about availability <span>↗</span></a>
          </div>
          <div className="vehicle-grid">
            {vehicles.slice(0, 3).map((vehicle) => <VehicleCard key={vehicle.id} vehicle={vehicle} />)}
          </div>
          <div className="vehicle-note"><span className="note-dot" /> Vehicle images and specifications shown here are illustrative sample listings, not confirmed stock.</div>
          <div className="mobile-link-wrap"><a href="#contact" className="text-link">Ask about availability <span>↗</span></a></div>
        </div>
      </section>

      <section className="section services-section" id="services">
        <div className="container">
          <div className="section-heading services-heading">
            <div>
              <div className="eyebrow"><span /> MORE THAN A SHOWROOM</div>
              <h2>Everything for the <em>journey.</em></h2>
            </div>
            <p className="section-lead">From choosing your vehicle to keeping it in great shape, find the support you need along the way.</p>
          </div>
          <div className="service-grid">
            {services.map((service) => (
              <article className="service-card" key={service.number}>
                <div className="service-card-top"><span>{service.number}</span><b aria-hidden="true">{service.icon}</b></div>
                <h3>{service.title}</h3>
                <p>{service.description}</p>
                <a href={service.href}>{service.link} <span>↗</span></a>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="feature-section" id="about">
        <div className="feature-image" role="img" aria-label="Modern SUV on a scenic road" />
        <div className="feature-content">
          <div className="eyebrow"><span /> THE AUTONATION DIFFERENCE</div>
          <h2>Driven by people.<br /><em>Built around you.</em></h2>
          <p>Choosing a vehicle is a big decision. We want every step to feel clear, considered and connected to what matters to you.</p>
          <div className="benefit-list">
            {benefits.map((benefit, index) => (
              <div className="benefit-item" key={benefit.title}>
                <div className="benefit-icon">{benefit.icon}</div>
                <div><b>{benefit.title}</b><p>{benefit.text}</p></div>
                <span className="benefit-number">0{index + 1}</span>
              </div>
            ))}
          </div>
          <a href="#contact" className="text-link">Get to know us <span>↗</span></a>
        </div>
      </section>

      <section className="finance-section" id="financing">
        <div className="finance-bg" />
        <div className="container finance-inner">
          <div className="finance-copy">
            <div className="eyebrow"><span /> YOUR NEXT STEP</div>
            <h2>Let&apos;s make your<br /><em>next move possible.</em></h2>
            <p>Have a vehicle in mind? Start a conversation with our team about financing enquiries and the options available to you.</p>
            <a href="#contact" className="button button-primary">Discuss your options <span>↗</span></a>
          </div>
          <div className="finance-mark" aria-hidden="true">AN<span>.</span></div>
        </div>
      </section>

      <section className="section contact-section" id="contact">
        <div className="container contact-layout">
          <div className="contact-copy">
            <div className="eyebrow"><span /> START A CONVERSATION</div>
            <h2>Where can we<br /><em>take you?</em></h2>
            <p>Tell us what you are looking for. Our team can follow up about vehicles, servicing, parts or financing.</p>
            <div className="contact-detail">
              <span className="contact-detail-icon">⌖</span>
              <div><small>LOCATION</small><b>Kigali, Rwanda</b></div>
            </div>
            <div className="contact-detail">
              <span className="contact-detail-icon">↗</span>
              <div><small>GET IN TOUCH</small><b>Send an enquiry using the form</b></div>
            </div>
            <div className="contact-disclaimer">Official contact details will be added once confirmed by the company.</div>
          </div>
          <div className="contact-form-panel">
            <div className="form-panel-heading"><span>YOUR ENQUIRY</span><b>01 <i>/</i> 01</b></div>
            <InquiryForm />
          </div>
        </div>
      </section>

      <section className="closing-banner">
        <div className="closing-image" />
        <div className="container closing-content">
          <div className="eyebrow"><span /> AUTONATION RWANDA</div>
          <h2>Your journey<br />starts <em>here.</em></h2>
          <a className="button button-primary" href="#contact">Let&apos;s get moving <span>↗</span></a>
        </div>
      </section>

      <footer className="site-footer">
        <div className="container footer-main">
          <div className="footer-brand-block">
            <BrandMark />
            <p>Your automotive journey, with a team ready to help you move forward.</p>
          </div>
          <div className="footer-column"><b>EXPLORE</b><a href="#home">Home</a><a href="#vehicles">Vehicles</a><a href="#services">Services</a></div>
          <div className="footer-column"><b>DISCOVER</b><a href="#financing">Financing</a><a href="#about">About us</a><a href="#contact">Contact</a></div>
          <div className="footer-column footer-location"><b>FIND US</b><span>Kigali, Rwanda</span><span>Official contact details to be confirmed</span></div>
        </div>
        <div className="container footer-bottom"><span>© {new Date().getFullYear()} AutoNation Rwanda. All rights reserved.</span><span>DRIVE INSPIRED <b>·</b> RWANDA</span></div>
      </footer>
    </main>
  );
}
