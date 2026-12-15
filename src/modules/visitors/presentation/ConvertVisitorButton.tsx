"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {useAdminLanguage} from "@/app/admin/AdminLanguage";

export function ConvertVisitorButton({ visitorId }: { visitorId: string }) {
  const router = useRouter();
  const {t}=useAdminLanguage();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function convert() {
    if (!window.confirm(t("Unataka kutengeneza rekodi ya mshirika hai kutoka kwa mgeni huyu?","Create an active church member record from this visitor?"))) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/visitors/"+visitorId+"/convert",{method:"POST"});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? t("Ubadilishaji haukufanikiwa.","Conversion failed."));
      router.push("/admin/members/"+result.member.id);
      router.refresh();
    } catch (e) { setError(e instanceof Error ? t(e.message) : t("Ubadilishaji haukufanikiwa.","Conversion failed.")); }
    finally { setBusy(false); }
  }
  return <div><button type="button" onClick={convert} disabled={busy} className="bg-[#173d30] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Converting…" : t("Msajili kama mshirika","Convert to member")}</button>{error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}</div>;
}
