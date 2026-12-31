"use client";

import { useEffect } from "react";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("AutoNation application error:", error); }, [error]);

  return (
    <main className="app-error-screen">
      <div className="app-error-card">
        <span className="app-error-mark">AN<span>.</span></span>
        <p className="app-error-kicker">TEMPORARY INTERRUPTION</p>
        <h1>That didn’t load as expected.</h1>
        <p>Previously saved records remain on the server. If you submitted a payment or sale just before the interruption, check its status before submitting it again. Try loading this page again, or return to the website.</p>
        <div className="app-error-actions">
          <button type="button" onClick={() => reset()}>Try again</button>
          <a href="/">Return to website</a>
        </div>
        {error.digest && <small>Reference: {error.digest}</small>}
      </div>
    </main>
  );
}