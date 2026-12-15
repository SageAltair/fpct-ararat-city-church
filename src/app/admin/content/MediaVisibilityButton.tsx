"use client";

import { useState } from "react";
import {useAdminLanguage} from "../AdminLanguage";

export default function MediaVisibilityButton({ id, isPublic }: { id: string; isPublic: boolean }) {
  const {t}=useAdminLanguage();
  const [visible, setVisible] = useState(isPublic);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function toggle() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/media/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ isPublic: !visible }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || t("Imeshindikana kusasisha mwonekano wa rasilimali.","Could not update resource visibility."));
      setVisible(!visible);
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? t(error.message) : t("Hitilafu ya mtandao. Jaribu tena.","Network error. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3">
      <button type="button" disabled={busy} onClick={toggle} className="border border-[#dfe3da] px-3 py-2 text-xs font-semibold">
        {busy ? t("Inasasisha...","Updating…") : visible ? t("Weka kuwa ya faragha","Make private") : t("Chapisha kwa umma","Publish publicly")}
      </button>
      {message && <p role="alert" className="mt-1 text-xs text-red-700">{message}</p>}
    </div>
  );
}
