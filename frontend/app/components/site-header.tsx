"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { BrandMark } from "./brand-mark";

const links = [
  { label: "Home", href: "/" },
  { label: "Vehicles", href: "/vehicles" },
  { label: "Services", href: "/#services" },
  { label: "Financing", href: "/#financing" },
  { label: "About", href: "/#about" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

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
          <nav id="primary-navigation" className={`desktop-nav${isOpen ? " nav-open" : ""}`} aria-label="Main navigation">
            {links.map((link) => (
              <a key={link.href} href={link.href} aria-current={pathname === link.href || (link.href === "/vehicles" && pathname.startsWith("/vehicles")) ? "page" : undefined} onClick={() => setIsOpen(false)}>{link.label}</a>
            ))}
            <a className="mobile-contact-link" href="/#contact" onClick={() => setIsOpen(false)}>Contact us</a>
          </nav>
          <a className="button button-nav" href="/#contact" onClick={() => setIsOpen(false)}>Let&apos;s talk <span aria-hidden="true">↗</span></a>
          <button
            className={`menu-toggle${isOpen ? " menu-toggle-open" : ""}`}
            type="button"
            aria-label={isOpen ? "Close menu" : "Open menu"}
            aria-controls="primary-navigation"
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
