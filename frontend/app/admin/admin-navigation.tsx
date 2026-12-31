"use client";

import { useEffect, useRef, useState } from "react";
import "./admin-navigation.css";
import "./admin-experience.css";

type AdminSection = "inventory" | "inquiries" | "sales" | "installments" | "companies";

type AdminNavigationProps = {
  active: AdminSection;
  adminEmail: string;
  onSignOut: () => void | Promise<void>;
  disabled?: boolean;
};

const items: Array<{ id: AdminSection; href: string; label: string; icon: string }> = [
  { id: "inventory", href: "/admin", label: "Vehicle inventory", icon: "▦" },
  { id: "inquiries", href: "/admin/inquiries", label: "Customer enquiries", icon: "✉" },
  { id: "sales", href: "/admin/sales", label: "Sales records", icon: "▤" },
  { id: "installments", href: "/admin/installments", label: "Installment tracking", icon: "◷" },
  { id: "companies", href: "/admin/companies", label: "Companies", icon: "▣" },
];

function initials(value: string) {
  return value.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase() || "AN";
}

export function AdminNavigation({ active, adminEmail, onSignOut, disabled = false }: AdminNavigationProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const menuToggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 900px)");
    const syncViewport = () => {
      setIsMobile(media.matches);
      if (!media.matches) setIsOpen(false);
    };
    syncViewport();
    media.addEventListener("change", syncViewport);
    return () => media.removeEventListener("change", syncViewport);
  }, []);

  useEffect(() => {
    if (!isOpen || !isMobile) return;
    const returnFocus = menuToggleRef.current;
    const previousOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    sidebarRef.current?.querySelector<HTMLAnchorElement>('.admin-navigation-link[aria-current="page"]')?.focus();

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setIsOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(
        sidebarRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') || [],
      ).filter((element) =>
        element.getClientRects().length > 0 &&
        getComputedStyle(element).visibility !== "hidden" &&
        !element.closest('[aria-hidden="true"]'),
      );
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
  }, [isOpen, isMobile]);

  useEffect(() => {
    if (disabled && isOpen) setIsOpen(false);
  }, [disabled, isOpen]);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await onSignOut();
      setIsOpen(false);
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <>
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <button
        ref={menuToggleRef}
        className={"admin-navigation-toggle" + (isOpen ? " is-open" : "")}
        type="button"
        aria-label={isOpen ? "Close admin navigation" : "Open admin navigation"}
        aria-controls="autonation-admin-navigation"
        aria-expanded={isOpen}
        disabled={disabled}
        title={disabled ? "Close the current editor before navigating away." : undefined}
        onClick={() => setIsOpen((current) => !current)}
      >
        <span /><span /><span />
      </button>

      {isOpen && isMobile && (
        <button
          className="admin-navigation-scrim"
          type="button"
          aria-label="Close admin navigation"
          onClick={() => setIsOpen(false)}
        />
      )}

      <aside
        ref={sidebarRef}
        id="autonation-admin-navigation"
        className={"admin-navigation-sidebar" + (isOpen ? " is-open" : "")}
        aria-label="Admin navigation"
        aria-hidden={isMobile && !isOpen}
      >
        <div className="admin-navigation-brand-row">
          <a className="admin-navigation-brand" href="/" tabIndex={!isMobile || isOpen ? 0 : -1} onClick={() => setIsOpen(false)}>
            <span>AN<span>.</span></span>
            <small>AUTONATION RWANDA</small>
          </a>
          <button className="admin-navigation-close" type="button" aria-label="Close admin navigation" onClick={() => setIsOpen(false)} tabIndex={!isMobile || isOpen ? 0 : -1}>×</button>
        </div>

        <div className="admin-navigation-caption">WORKSPACE</div>
        <nav className="admin-navigation-links" aria-label="Admin workspace">
          {items.map((item) => (
            <a
              key={item.id}
              href={item.href}
              className={"admin-navigation-link" + (active === item.id ? " is-active" : "")}
              aria-current={active === item.id ? "page" : undefined}
              tabIndex={!isMobile || isOpen ? 0 : -1}
              onClick={() => setIsOpen(false)}
            >
              <span aria-hidden="true">{item.icon}</span>
              {item.label}
              {active === item.id && <i aria-hidden="true" />}
            </a>
          ))}
        </nav>

        <a className="admin-navigation-public-link" href="/vehicles" tabIndex={!isMobile || isOpen ? 0 : -1} onClick={() => setIsOpen(false)}>
          <span aria-hidden="true">↗</span>
          View public inventory
        </a>

        <div className="admin-navigation-footer">
          <div className="admin-navigation-user">
            <span>{initials(adminEmail)}</span>
            <div><strong>Administrator</strong><small title={adminEmail}>{adminEmail}</small></div>
          </div>
          <button type="button" onClick={() => void handleSignOut()} disabled={signingOut} tabIndex={!isMobile || isOpen ? 0 : -1}>
            {signingOut ? "Signing out…" : "Sign out"}
            <span aria-hidden="true">↗</span>
          </button>
        </div>
      </aside>
    </>
  );
}
