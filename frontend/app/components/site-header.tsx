"use client";

import { useEffect, useRef, useState } from "react";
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
  const headerRef = useRef<HTMLElement>(null);
  const menuToggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setIsOpen(false), [pathname]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 721px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setIsOpen(false);
    };
    closeOnDesktop();
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const returnFocus = menuToggleRef.current;
    const previousOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    const getFocusable = () => Array.from(
      headerRef.current?.querySelectorAll<HTMLElement>(
        '#primary-navigation a[href], .menu-toggle:not([disabled])',
      ) || [],
    ).filter((element) =>
      element.getClientRects().length > 0 &&
      getComputedStyle(element).visibility !== "hidden" &&
      !element.closest('[aria-hidden="true"]'),
    );

    getFocusable()[0]?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setIsOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = getFocusable();
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      if (returnFocus?.isConnected) returnFocus.focus();
    };
  }, [isOpen]);

  return (
    <>
    <a href="#main-content" className="skip-link">Skip to main content</a>
    <header ref={headerRef} className="site-header">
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
          ref={menuToggleRef}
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
