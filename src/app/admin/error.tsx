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
    <main className="min-h-[60vh] bg-[#f6f6f2] px-5 py-10 text-[#263b30] sm:px-8">
      <section
        role="alert"
        aria-labelledby="admin-error-title"
        className="mx-auto mt-8 max-w-xl border border-[#e1e3dc] bg-white p-6 sm:p-8"
      >
        <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#a18450]">
          FPCT ARARAT CITY CHURCH
        </p>
        <h1 id="admin-error-title" className="mt-3 font-serif text-3xl">
          <AdminText sw="Taarifa hazikuweza kupakiwa" en="This page could not be loaded" />
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#6c766e]">
          <AdminText
            sw="Hitilafu imetokea wakati wa kufungua ukurasa. Jaribu tena au rudi kwenye eneo la kazi."
            en="Something went wrong while opening this page. Try again or return to the workspace."
          />
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="min-h-11 bg-[#173d30] px-5 py-3 text-sm font-semibold text-white"
          >
            <AdminText sw="Jaribu tena" en="Try again" />
          </button>
          <Link
            href="/admin"
            className="inline-flex min-h-11 items-center border border-[#d9ded6] px-5 py-3 text-sm font-semibold text-[#315b46]"
          >
            <AdminText sw="Rudi kwenye eneo la kazi" en="Return to workspace" />
          </Link>
        </div>
      </section>
    </main>
  );
}
