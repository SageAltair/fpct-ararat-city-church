"use client";

import { useState } from "react";
import { useAdminLanguage } from "@/app/admin/AdminLanguage";

type Registration = {
  id: string;
  attendee_name: string;
  phone_number: string | null;
  email: string | null;
  status: "registered" | "attended" | "cancelled";
  created_at: string;
};

export default function RegistrationRoster({
  eventId,
  initial,
  total,
}: {
  eventId: string;
  initial: Registration[];
  total: number;
}) {
  const { t } = useAdminLanguage();
  const [rows, setRows] = useState(initial);
  const [loadedTotal, setLoadedTotal] = useState(total);
  const [busy, setBusy] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const statusLabel = (value: Registration["status"]) =>
    ({
      registered: t("Imesajiliwa", "Registered"),
      attended: t("Amehudhuriwa", "Attended"),
      cancelled: t("Imeghairiwa", "Cancelled"),
    })[value];

  async function update(id: string, status: Registration["status"]) {
    setBusy(id);
    setError("");
    try {
      const response = await fetch("/api/events/" + eventId + "/registrations", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ registrationId: id, status }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(t(result.error || "Could not update registration."));
        return;
      }
      setRows((current) => current.map((row) => (row.id === id ? { ...row, status } : row)));
    } catch {
      setError(t("Imeshindikana kusasisha usajili.", "Could not update registration."));
    } finally {
      setBusy(null);
    }
  }

  async function loadMore() {
    setLoadingMore(true);
    setError("");
    try {
      const response = await fetch(
        "/api/events/" + eventId + "/registrations?offset=" + rows.length,
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load registrations.");
      setRows((current) => [...current, ...result.registrations]);
      setLoadedTotal(result.total);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? t(cause.message)
          : t("Imeshindikana kupakia usajili.", "Could not load registrations."),
      );
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="mt-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--fpct-admin-workspace-muted)]">
          {rows.length} / {loadedTotal} {t("usajili", "registrations")}
        </p>
        <p className="text-xs text-[var(--fpct-finance-muted-soft)]">
          {t(
            "Weka alama ya waliohudhuria baada ya kuthibitisha mahudhurio.",
            "Mark attendees as present after check-in.",
          )}
        </p>
      </div>
      {error && <p role="alert" className="mb-3 border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <div className="overflow-hidden border border-[var(--fpct-ministry-border)] bg-white">
        <div className="divide-y divide-[var(--fpct-finance-divider)] sm:hidden">
          {rows.map((row) => (
            <article key={row.id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold text-[var(--fpct-admin-workspace-text)]">{row.attendee_name}</p>
                <span className="shrink-0 border border-[var(--fpct-attendance-status-border)] bg-[var(--fpct-attendance-status-surface)] px-2 py-1 text-[10px] font-semibold uppercase text-[var(--fpct-ministry-status-active)]">{statusLabel(row.status)}</span>
              </div>
              <p className="break-all text-xs text-[var(--fpct-admin-workspace-muted)]">{row.phone_number || row.email || t("Haijatolewa", "Not supplied")}</p>
              <div className="flex flex-wrap gap-2">
                <button disabled={busy === row.id || row.status !== "registered"} onClick={() => update(row.id, "attended")} className="min-h-10 border border-[var(--fpct-content-waitlist-border)] px-3 py-2 text-xs disabled:opacity-40">{t("Amehudhuriwa", "Present")}</button>
                <button disabled={busy === row.id || row.status !== "registered"} onClick={() => update(row.id, "cancelled")} className="min-h-10 border border-[var(--fpct-finance-reversal-border)] px-3 py-2 text-xs disabled:opacity-40">{t("Ghairi", "Cancel")}</button>
              </div>
            </article>
          ))}
        </div>
        <div className="hidden overflow-x-auto sm:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-[var(--fpct-audit-table-head)] text-[10px] uppercase tracking-widest text-[var(--fpct-admin-workspace-muted)]">
            <tr>
              <th className="p-3">{t("Mshiriki", "Attendee")}</th>
              <th className="p-3">{t("Mawasiliano", "Contact")}</th>
              <th className="p-3">{t("Hali", "Status")}</th>
              <th className="p-3">{t("Sasisha", "Update")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-[var(--fpct-finance-divider)]">
                <td className="p-3 font-medium">{row.attendee_name}</td>
                <td className="p-3 text-xs text-[var(--fpct-admin-workspace-muted)]">
                  {row.phone_number || row.email || t("Haijatolewa", "Not supplied")}
                </td>
                <td className="p-3 capitalize">{statusLabel(row.status)}</td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      disabled={busy === row.id || row.status !== "registered"}
                      onClick={() => update(row.id, "attended")}
                      className="border border-[var(--fpct-content-waitlist-border)] px-2 py-1 text-xs disabled:opacity-40"
                    >
                      {t("Amehudhuriwa", "Present")}
                    </button>
                    <button
                      disabled={busy === row.id || row.status !== "registered"}
                      onClick={() => update(row.id, "cancelled")}
                      className="border border-[var(--fpct-finance-reversal-border)] px-2 py-1 text-xs disabled:opacity-40"
                    >
                      {t("Ghairi", "Cancel")}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {rows.length === 0 && (
          <p className="p-8 text-sm text-[var(--fpct-admin-workspace-muted)]">
            {t("Bado hakuna usajili.", "No registrations yet.")}
          </p>
        )}
      </div>
      {rows.length < loadedTotal && (
        <button
          type="button"
          disabled={loadingMore}
          onClick={loadMore}
          className="mt-4 border border-[var(--fpct-content-waitlist-border)] px-4 py-2 text-sm disabled:opacity-50"
        >
          {loadingMore
            ? t("Inapakia...", "Loading...")
            : t("Pakia zaidi", "Load more registrations")}
        </button>
      )}
    </div>
  );
}
