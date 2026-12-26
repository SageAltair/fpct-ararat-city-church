"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

export default function LocalizedNotFound() {
  const params = useParams<{ locale?: string }>();
  const isEnglish = params.locale === "en";

  return (
    <main className="fpct-state-page" aria-labelledby="fpct-state-title">
      <section className="fpct-state-panel">
        <p className="fpct-state-code" aria-hidden="true">404</p>
        <p className="fpct-state-eyebrow">FPCT ARARAT CITY CHURCH</p>
        <h1 id="fpct-state-title">
          {isEnglish ? "This page could not be found" : "Ukurasa huu haukupatikana"}
        </h1>
        <p className="fpct-state-copy">
          {isEnglish
            ? "The address may be incorrect, or the page may have moved."
            : "Anwani inaweza kuwa si sahihi, au ukurasa umehamishwa."}
        </p>
        <Link className="fpct-state-primary" href={isEnglish ? "/en" : "/sw"}>
          {isEnglish ? "Back to home" : "Rudi mwanzo"}
        </Link>
      </section>
    </main>
  );
}
