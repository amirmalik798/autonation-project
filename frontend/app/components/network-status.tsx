"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import "./network-status.css";

type ConnectionState = "checking" | "online" | "offline" | "unreachable" | "service-unavailable";
type HealthPayload = { status?: string; database?: string };

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002").replace(/\/$/, "");

export function NetworkStatus() {
  const [state, setState] = useState<ConnectionState>("checking");
  const [recovered, setRecovered] = useState(false);
  const stateRef = useRef<ConnectionState>("checking");
  const recoveryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeProbe = useRef<AbortController | null>(null);

  const updateState = useCallback((next: ConnectionState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const checkConnection = useCallback(async (announceRecovery = false) => {
    if (!navigator.onLine) {
      activeProbe.current?.abort();
      updateState("offline");
      return;
    }

    const previous = stateRef.current;
    if (previous !== "online") updateState("checking");

    activeProbe.current?.abort();
    const controller = new AbortController();
    activeProbe.current = controller;
    const timeout = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch(API_BASE + "/api/health", {
        method: "GET",
        cache: "no-store",
        credentials: "omit",
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });

      // A newer probe may have replaced this one while the request was in flight.
      if (activeProbe.current !== controller) return;

      if (!response.ok) {
        updateState("service-unavailable");
        return;
      }

      const payload = (await response.json().catch(() => ({}))) as HealthPayload;
      if (activeProbe.current !== controller) return;
      if (payload.status !== "ok" || (payload.database && payload.database !== "connected")) {
        updateState("service-unavailable");
        return;
      }

      updateState("online");
      if (announceRecovery && previous !== "online" && previous !== "checking") {
        setRecovered(true);
        if (recoveryTimer.current) clearTimeout(recoveryTimer.current);
        recoveryTimer.current = setTimeout(() => setRecovered(false), 4200);
      }
    } catch {
      if (activeProbe.current === controller) {
        updateState(!navigator.onLine ? "offline" : "unreachable");
      }
    } finally {
      clearTimeout(timeout);
      if (activeProbe.current === controller) activeProbe.current = null;
    }
  }, [updateState]);

  useEffect(() => {
    void checkConnection(false);
    const handleOffline = () => {
      activeProbe.current?.abort();
      updateState("offline");
    };
    const handleOnline = () => void checkConnection(true);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void checkConnection(true);
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void checkConnection(true);
    }, 30000);

    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(interval);
      activeProbe.current?.abort();
      if (recoveryTimer.current) clearTimeout(recoveryTimer.current);
    };
  }, [checkConnection, updateState]);

  if (state === "online" && !recovered) return null;

  const messages: Record<Exclude<ConnectionState, "online">, { title: string; body: string }> = {
    checking: {
      title: "Checking connection",
      body: "Checking that AutoNation services are reachable. If you just submitted a sale or payment, verify its status before trying again.",
    },
    offline: {
      title: "You are offline",
      body: "Your device has no network connection. Changes cannot be confirmed. Keep this page open and retry after reconnecting.",
    },
    unreachable: {
      title: "AutoNation cannot be reached",
      body: "Your browser cannot reach the application service. Check your internet connection and try again.",
    },
    "service-unavailable": {
      title: "AutoNation services are unavailable",
      body: "The application or database is not responding normally. Avoid repeating sales or payment actions until the service is restored.",
    },
  };

  return (
    <>
      {state !== "online" && (
        <div className={"network-status-banner is-" + state} role="status" aria-live="polite">
          <span className="network-status-indicator" aria-hidden="true">
            {state === "checking" ? <span className="network-status-spinner" /> : <span className="network-status-icon">!</span>}
          </span>
          <span className="network-status-copy">
            <strong>{messages[state].title}</strong>
            <span>{messages[state].body}</span>
          </span>
          <button type="button" className="network-status-retry" onClick={() => void checkConnection(true)} disabled={state === "checking"}>
            {state === "checking" ? "Checking…" : "Try again"}
          </button>
        </div>
      )}
      {recovered && state === "online" && (
        <div className="network-status-toast" role="status" aria-live="polite">
          <span aria-hidden="true">✓</span>
          <span>
            <strong>Connection restored</strong>
            <small>AutoNation is reachable again. Refresh any list that was interrupted and review unfinished actions before retrying them.</small>
          </span>
          <button type="button" aria-label="Dismiss connection restored message" onClick={() => setRecovered(false)}>×</button>
        </div>
      )}
    </>
  );
}