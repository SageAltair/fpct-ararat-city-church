"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Error({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const pathname = usePathname();
  const isEnglish = pathname === "/en" || pathname.startsWith("/en/");
  const homeHref = isEnglish ? "/en" : "/sw";

  return (
    <main className="fpct-state-page" aria-labelledby="fpct-state-title">
      <section className="fpct-state-panel">
        <p className="fpct-state-eyebrow">FPCT ARARAT CITY CHURCH</p>
        <h1 id="fpct-state-title">
          {isEnglish ? "Something went wrong" : "Hitilafu imetokea"}
        </h1>
        <p className="fpct-state-copy">
          {isEnglish
            ? "The page could not be loaded. You can try again or return to the home page."
            : "Ukurasa haukuweza kufunguka. Unaweza kujaribu tena au kurudi mwanzo."}
        </p>
        <div className="fpct-state-actions">
          <button className="fpct-state-primary" type="button" onClick={() => reset()}>
            {isEnglish ? "Try again" : "Jaribu tena"}
          </button>
          <Link className="fpct-state-secondary" href={homeHref}>
            {isEnglish ? "Return to home" : "Rudi mwanzo"}
          </Link>
        </div>
      </section>
    </main>
  );
}
