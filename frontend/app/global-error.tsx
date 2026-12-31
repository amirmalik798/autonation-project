"use client";

import "./globals.css";
import "./resilience.css";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main className="app-error-screen">
          <div className="app-error-card">
            <span className="app-error-mark">AN<span>.</span></span>
            <p className="app-error-kicker">APPLICATION INTERRUPTION</p>
            <h1>AutoNation needs to reload.</h1>
            <p>An unexpected error interrupted the experience. Previously saved records remain on the server. If you submitted a payment or sale just before the interruption, check its status before submitting it again.</p>
            <div className="app-error-actions"><button type="button" onClick={() => reset()}>Reload experience</button><a href="/">Return to website</a></div>
          </div>
        </main>
      </body>
    </html>
  );
}