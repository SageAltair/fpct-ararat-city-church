"use client";

import { useState } from "react";
import { useAdminLanguage } from "../AdminLanguage";

export default function UncertainCampaignRetry({ campaignId, count }: { campaignId: string; count: number }) {
  const { t } = useAdminLanguage();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function retry() {
    if (!window.confirm(t(
      "Kagua kwanza kumbukumbu za SMTP. Endelea tu ikiwa zimethibitisha kuwa ujumbe haukukubaliwa; vinginevyo nakala inaweza kutumwa.",
      "Check SMTP records first. Continue only if they confirm the message was not accepted; otherwise a duplicate could be sent.",
    ))) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/email-campaigns/" + campaignId + "/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ retryUncertain: true }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t("Jaribio halikufaulu.", "Retry failed."));
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("Jaribio halikufaulu.", "Retry failed."));
    } finally {
      setBusy(false);
    }
  }

  return <div className="mt-2">
    <p className="text-xs text-[var(--fpct-communication-warning)]">{count} {t("ujumbe haujathibitishwa na SMTP", "message(s) have an uncertain SMTP outcome")}</p>
    <button type="button" disabled={busy} onClick={() => void retry()} className="mt-1 border border-[var(--fpct-admin-workspace-accent)] px-3 py-2 text-xs text-[var(--fpct-communication-retry-text)] disabled:opacity-50">
      {busy ? t("Inajaribu...", "Retrying...") : t("Thibitisha kutumwa upya", "Confirm safe retry")}
    </button>
    {message && <p role="alert" className="mt-1 text-xs text-red-700">{message}</p>}
  </div>;
}
