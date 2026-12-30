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

  useEffect(() => setIsOpen(false), [pathname]);

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <>
    <header className="site-header">
      <div className="container nav-row">
        <BrandMark />
        <nav id="primary-navigation" className={`desktop-nav${isOpen ? " nav-open" : ""}`} aria-label="Main navigation">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              aria-current={pathname === link.href || (link.href === "/vehicles" && pathname.startsWith("/vehicles")) ? "page" : undefined}
              onClick={() => setIsOpen(false)}
            >
              {link.label}
            </a>
          ))}
          <a className="mobile-contact-link" href="/#contact" onClick={() => setIsOpen(false)}>
            Contact us <span aria-hidden="true">↗</span>
          </a>
        </nav>
        <a className="button button-nav" href="/#contact" onClick={() => setIsOpen(false)}>
          Let&apos;s talk <span aria-hidden="true">↗</span>
        </a>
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
    {isOpen && (
      <button className="mobile-menu-backdrop" type="button" aria-label="Close navigation menu" onClick={() => setIsOpen(false)} />
    )}
    </>
  );
}
