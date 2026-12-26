"use client";

import { useState, type FormEvent } from "react";
import { useAdminLanguage } from "../AdminLanguage";

export default function MediaVisibilityButton({ id, isPublic }: { id: string; isPublic: boolean }) {
  const { t } = useAdminLanguage();
  const [visible, setVisible] = useState(isPublic);
  const [showRights, setShowRights] = useState(false);
  const [rightsBasis, setRightsBasis] = useState("church_authored");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function updateVisibility(nextPublic: boolean, rights?: Record<string, unknown>) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/media/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ isPublic: nextPublic, ...(rights ? { rights } : {}) }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || t("Imeshindikana kusasisha mwonekano wa rasilimali.", "Could not update resource visibility."));
      setVisible(nextPublic);
      setShowRights(false);
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? t(error.message) : t("Hitilafu ya mtandao. Jaribu tena.", "Network error. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  function submitRights(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void updateVisibility(true, {
      basis: form.get("rightsBasis"),
      rightsHolder: form.get("rightsHolder"),
      evidenceReference: form.get("rightsEvidenceReference"),
      permissionDate: form.get("rightsPermissionDate"),
      distributionScope: form.get("rightsDistributionScope"),
      confirmed: form.get("rightsConfirmed") === "on",
    });
  }

  return (
    <div className="mt-3">
      {!visible && !showRights && (
        <button type="button" disabled={busy} onClick={() => setShowRights(true)} className="border border-[var(--fpct-content-media-control-border)] px-3 py-2 text-xs font-semibold">
          {t("Chapisha kwa umma", "Publish publicly")}
        </button>
      )}
      {visible && (
        <button type="button" disabled={busy} onClick={() => void updateVisibility(false)} className="border border-[var(--fpct-content-media-control-border)] px-3 py-2 text-xs font-semibold">
          {busy ? t("Inasasisha...", "Updating...") : t("Weka kuwa ya faragha", "Make private")}
        </button>
      )}
      {showRights && (
        <form onSubmit={submitRights} className="mt-3 grid gap-3 border border-[var(--fpct-content-rights-border)] bg-[var(--fpct-content-rights-surface)] p-3">
          <p className="text-xs font-semibold">{t("Thibitisha haki kabla ya kuchapisha", "Verify rights before publishing")}</p>
          <label className="studio-field">
            <span>{t("Msingi wa haki", "Rights basis")} *</span>
            <select name="rightsBasis" value={rightsBasis} onChange={(event) => setRightsBasis(event.target.value)} required>
              <option value="church_authored">{t("Imeandikwa na kanisa", "Church-authored")}</option>
              <option value="public_domain">{t("Kazi ya umma (public domain)", "Public-domain work")}</option>
              <option value="written_permission">{t("Ruhusa ya maandishi", "Written permission")}</option>
            </select>
          </label>
          <label className="studio-field">
            <span>{t("Mwandishi au mwenye haki", "Author or rights holder")} *</span>
            <input name="rightsHolder" required minLength={2} maxLength={180} />
          </label>
          <label className="studio-field">
            <span>{t("Rejea ya ushahidi", "Evidence reference")} *</span>
            <input name="rightsEvidenceReference" required minLength={3} maxLength={500} />
          </label>
          {rightsBasis === "written_permission" && (
            <label className="studio-field">
              <span>{t("Tarehe ya ruhusa", "Permission date")} *</span>
              <input type="date" name="rightsPermissionDate" required max={new Date().toISOString().slice(0, 10)} />
            </label>
          )}
          <label className="studio-field">
            <span>{t("Wigo wa ruhusa", "Distribution scope")} *</span>
            <textarea name="rightsDistributionScope" required minLength={10} maxLength={500} rows={2} />
          </label>
          <label className="studio-check">
            <input type="checkbox" name="rightsConfirmed" required />
            <span>{t("Nimekagua ushahidi na kuthibitisha ruhusa ya usambazaji wa umma mtandaoni.", "I reviewed the evidence and confirm public online distribution is permitted.")}</span>
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="studio-primary">{busy ? t("Inasasisha...", "Publishing...") : t("Thibitisha na uchapishe", "Confirm and publish")}</button>
            <button type="button" disabled={busy} onClick={() => setShowRights(false)} className="border border-[var(--fpct-content-media-control-border)] px-3 py-2 text-xs">{t("Ghairi", "Cancel")}</button>
          </div>
        </form>
      )}
      {message && <p role="alert" className="mt-1 text-xs text-red-700">{message}</p>}
    </div>
  );
}
