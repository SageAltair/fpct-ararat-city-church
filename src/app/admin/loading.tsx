"use client";

import AdminText from "./AdminText";

export default function AdminLoading() {
  return (
    <main
      className="min-h-[60vh] bg-[var(--fpct-admin-workspace-page)] px-5 py-10 text-[var(--fpct-text)] sm:px-8"
      aria-busy="true"
      aria-live="polite"
      aria-label="Loading page"
    >
      <div className="mx-auto max-w-7xl animate-pulse">
        <div className="h-3 w-32 rounded bg-[var(--fpct-admin-skeleton-block)]" />
        <div className="mt-7 h-10 w-2/3 max-w-md rounded bg-[var(--fpct-admin-skeleton-block)]" />
        <div className="mt-3 h-4 w-full max-w-xl rounded bg-[var(--fpct-admin-skeleton-copy)]" />
        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-24 rounded border border-[var(--fpct-public-border)] bg-white p-5">
              <div className="h-3 w-24 rounded bg-[var(--fpct-admin-skeleton-copy)]" />
              <div className="mt-4 h-7 w-16 rounded bg-[var(--fpct-admin-skeleton-block)]" />
            </div>
          ))}
        </div>
        <div className="mt-8 rounded border border-[var(--fpct-public-border)] bg-white p-5">
          <div className="h-4 w-40 rounded bg-[var(--fpct-admin-skeleton-copy)]" />
          <div className="mt-5 space-y-3">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="h-12 rounded bg-[var(--fpct-admin-skeleton-row)]" />
            ))}
          </div>
        </div>
        <p className="mt-5 text-xs text-[var(--fpct-muted)]">
          <AdminText sw="Inapakia taarifa..." en="Loading information..." />
        </p>
      </div>
    </main>
  );
}
