"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {useAdminLanguage} from "@/app/admin/AdminLanguage";

export function VisitorConsentControl({ visitorId, consent }: { visitorId: string; consent: boolean }) {
  const router = useRouter();
  const {t}=useAdminLanguage();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function update() {
    const next = !consent;
    if (next && !window.confirm(t("Thibitisha kuwa mgeni amekubali waziwazi kupokea simu au ujumbe wa ufuatiliaji kutoka kanisani.","Confirm that the visitor explicitly agreed to receive church follow-up calls or messages."))) return;
    if (!next && !window.confirm(t("Unataka kuondoa ruhusa ya simu na ujumbe wa baadaye?","Revoke permission for future calls and messages?"))) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/visitors/"+visitorId,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({consentToContact:next})});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? t("Imeshindikana kusasisha ruhusa.","Permission could not be updated."));
      router.refresh();
    } catch(e) { setError(e instanceof Error ? t(e.message) : t("Imeshindikana kusasisha ruhusa.","Permission could not be updated.")); }
    finally { setBusy(false); }
  }
  return <div className="mt-3"><button type="button" onClick={update} disabled={busy} className="border border-[#dce5dc] px-3 py-2 text-xs font-semibold text-[#315b46] disabled:opacity-50">{busy ? "Saving…" : consent ? t("Ondoa ruhusa ya mawasiliano","Revoke contact permission") : t("Rekodi ruhusa ya mawasiliano","Record contact permission")}</button>{error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}{!consent && <p className="mt-2 text-[10px] text-[#899188]">{t("Rekodi ridhaa baada tu ya mgeni kukubali waziwazi.","Only record consent after the visitor has explicitly agreed.")}</p>}</div>;
}
