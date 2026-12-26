import Link from "next/link";

export default function NotFound() {
  return (
    <main className="fpct-state-page" aria-labelledby="fpct-state-title">
      <section className="fpct-state-panel">
        <p className="fpct-state-code" aria-hidden="true">404</p>
        <p className="fpct-state-eyebrow">FPCT ARARAT CITY CHURCH</p>
        <h1 id="fpct-state-title">Ukurasa huu haukupatikana</h1>
        <p className="fpct-state-copy">
          Anwani inaweza kuwa si sahihi, au ukurasa umehamishwa.
        </p>
        <Link className="fpct-state-primary" href="/sw">
          Rudi mwanzo
        </Link>
      </section>
    </main>
  );
}
