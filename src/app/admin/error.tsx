"use client";

import Link from "next/link";
import AdminText from "./AdminText";

export default function AdminError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="min-h-[60vh] bg-[var(--fpct-admin-workspace-page)] px-5 py-10 text-[var(--fpct-text)] sm:px-8">
      <section
        role="alert"
        aria-labelledby="admin-error-title"
        className="mx-auto mt-8 max-w-xl border border-[var(--fpct-public-border)] bg-white p-6 sm:p-8"
      >
        <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[var(--fpct-accent)]">
          FPCT ARARAT CITY CHURCH
        </p>
        <h1 id="admin-error-title" className="mt-3 font-serif text-3xl">
          <AdminText sw="Taarifa hazikuweza kupakiwa" en="This page could not be loaded" />
        </h1>
        <p className="mt-3 text-sm leading-6 text-[var(--fpct-muted)]">
          <AdminText
            sw="Hitilafu imetokea wakati wa kufungua ukurasa. Jaribu tena au rudi kwenye eneo la kazi."
            en="Something went wrong while opening this page. Try again or return to the workspace."
          />
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="min-h-11 bg-[var(--fpct-brand)] px-5 py-3 text-sm font-semibold text-white"
          >
            <AdminText sw="Jaribu tena" en="Try again" />
          </button>
          <Link
            href="/admin"
            className="inline-flex min-h-11 items-center border border-[var(--fpct-visitor-border-muted)] px-5 py-3 text-sm font-semibold text-[var(--fpct-soft-text)]"
          >
            <AdminText sw="Rudi kwenye eneo la kazi" en="Return to workspace" />
          </Link>
        </div>
      </section>
    </main>
  );
}
