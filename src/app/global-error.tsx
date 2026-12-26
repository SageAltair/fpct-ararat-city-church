"use client";

import Link from "next/link";
import "./globals.css";
import "./fpct-design-overrides.css";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="sw">
      <body>
        <main className="fpct-state-page" aria-labelledby="fpct-state-title">
          <section className="fpct-state-panel">
            <p className="fpct-state-eyebrow">FPCT ARARAT CITY CHURCH</p>
            <h1 id="fpct-state-title">Ukurasa haukuweza kufunguka</h1>
            <p className="fpct-state-copy">
              Hitilafu ya mfumo imezuia ukurasa huu kufunguka. Jaribu tena au rudi mwanzo.
            </p>
            <div className="fpct-state-actions">
              <button className="fpct-state-primary" type="button" onClick={() => reset()}>
                Jaribu tena
              </button>
              <Link className="fpct-state-secondary" href="/sw">
                Rudi mwanzo
              </Link>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
