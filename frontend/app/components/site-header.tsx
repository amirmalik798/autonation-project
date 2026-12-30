"use client";

import { useState } from "react";
import { BrandMark } from "./brand-mark";

const links = [
  { label: "Home", href: "/" },
  { label: "Vehicles", href: "/vehicles" },
  { label: "Services", href: "/#services" },
  { label: "Financing", href: "/#financing" },
  { label: "About", href: "/#about" },
];

export function SiteHeader() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <div className="topbar">
        <div className="container topbar-inner">
          <span><i className="status-dot" /> YOUR AUTOMOTIVE PARTNER IN RWANDA</span>
          <span className="topbar-location">KIGALI <b>·</b> RWANDA</span>
        </div>
      </div>
      <header className="site-header">
        <div className="container nav-row">
          <BrandMark />
          <nav className={`desktop-nav${isOpen ? " nav-open" : ""}`} aria-label="Main navigation">
            {links.map((link) => (
              <a key={link.href} href={link.href} onClick={() => setIsOpen(false)}>{link.label}</a>
            ))}
            <a className="mobile-contact-link" href="/#contact" onClick={() => setIsOpen(false)}>Contact us</a>
          </nav>
          <a className="button button-nav" href="/#contact">Let&apos;s talk <span aria-hidden="true">↗</span></a>
          <button
            className={`menu-toggle${isOpen ? " menu-toggle-open" : ""}`}
            aria-label={isOpen ? "Close menu" : "Open menu"}
            aria-expanded={isOpen}
            onClick={() => setIsOpen((value) => !value)}
          >
            <span /><span /><span />
          </button>
        </div>
      </header>
    </>
  );
}
