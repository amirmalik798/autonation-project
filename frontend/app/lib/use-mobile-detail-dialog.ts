"use client";

import { useEffect, useRef, useState } from "react";

type DetailPanelRef = {
  current: HTMLElement | null;
};

/**
 * Gives the full-screen detail panel on narrow screens modal behavior:
 * focus moves inside, Tab stays inside, Escape closes it, and focus returns
 * to the record that opened it. Desktop side-by-side detail panels stay non-modal.
 */
export function useMobileDetailDialog(
  isOpen: boolean,
  panelRef: DetailPanelRef,
  onClose: () => void,
  closeOnEscape = true,
  trapFocus = true,
): boolean {
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const onCloseRef = useRef(onClose);
  const closeOnEscapeRef = useRef(closeOnEscape);
  const trapFocusRef = useRef(trapFocus);

  onCloseRef.current = onClose;
  closeOnEscapeRef.current = closeOnEscape;
  trapFocusRef.current = trapFocus;

  useEffect(() => {
    const media = window.matchMedia("(max-width: 650px)");
    const syncViewport = () => setIsMobileViewport(media.matches);
    syncViewport();
    media.addEventListener("change", syncViewport);
    return () => media.removeEventListener("change", syncViewport);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    if (!isMobileViewport) {
      const handleDesktopEscape = (event: KeyboardEvent) => {
        if (event.key !== "Escape" || !closeOnEscapeRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
      };
      window.addEventListener("keydown", handleDesktopEscape);
      return () => window.removeEventListener("keydown", handleDesktopEscape);
    }

    const panel = panelRef.current;
    if (!panel) return;

    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const previousOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    const getFocusable = () => Array.from(
      panel.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]):not([tabindex="-1"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((element) =>
      element.getClientRects().length > 0 &&
      getComputedStyle(element).visibility !== "hidden" &&
      !element.closest('[aria-hidden="true"]'),
    );

    const initialTarget = getFocusable()[0] || panel;
    initialTarget.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && closeOnEscapeRef.current) {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key !== "Tab" || !trapFocusRef.current) return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || !panel.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [isOpen, isMobileViewport, panelRef]);

  return isMobileViewport;
}
