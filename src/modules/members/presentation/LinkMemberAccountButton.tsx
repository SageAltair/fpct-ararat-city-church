"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminLanguage } from "@/app/admin/AdminLanguage";

export function LinkMemberAccountButton({ memberId }: { memberId: string }) {
  const router = useRouter();
  const {t}=useAdminLanguage();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function link() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/members/" + memberId + "/link-account", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? t("Kuunganisha akaunti hakukufanikiwa.","Account linking failed."));
      setMessage(t("Akaunti iliyothibitishwa imeunganishwa. Mshirika sasa anaweza kuingia.","Verified account linked. The member can now sign in."));
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? t(error.message) : t("Kuunganisha akaunti hakukufanikiwa.","Account linking failed."));
    } finally { setBusy(false); }
  }
  return (
    <div className="mt-5 border-t border-[#e8eae4] pt-5">
      <p className="text-xs font-semibold text-[#334a3b]">{t("Ufikiaji wa akaunti ya mshirika","Member portal access")}</p>
      <p className="mt-1 text-xs leading-5 text-[#7a837a]">{t("Unganisha akaunti iliyopo na kuthibitishwa ya kuingia yenye anwani hiyo hiyo ya barua pepe. Hii haitengenezi nenosiri wala kutuma mwaliko.","Link an existing verified sign-in account with the same email address. This does not create a password or send an invitation.")}</p>
      <button type="button" onClick={link} disabled={busy} className="mt-3 border border-[#c9d5ca] px-4 py-2.5 text-xs font-semibold text-[#315b46] hover:bg-[#f3f6f1] disabled:opacity-50">{busy ? t("Inaunganisha...","Linking…") : t("Unganisha akaunti iliyothibitishwa","Link verified account")}</button>
      {message && <p role="status" className="mt-3 text-xs text-[#536b58]">{message}</p>}
    </div>
  );
}
