"use client";
import { useState } from "react";
import {useAdminLanguage} from "@/app/admin/AdminLanguage";
const roleLabels:Record<string,[string,string]>={member:["Mshirika wa kawaida","Ordinary member"],pastor:["Mchungaji","Pastor"],secretary:["Katibu wa kanisa","Church secretary"],church_admin:["Msimamizi wa kanisa","Church administrator"],ministry_leader:["Kiongozi wa huduma","Ministry leader"],finance_officer:["Afisa fedha","Finance officer"],media_editor:["Mhariri wa maudhui","Media editor"],super_admin:["Msimamizi mkuu","Super administrator"]};
const roles = [
  ["member", "Ordinary member"], ["pastor", "Pastor"], ["secretary", "Church secretary"], ["church_admin", "Church administrator"],
  ["ministry_leader", "Ministry leader"], ["finance_officer", "Finance officer"], ["media_editor", "Media editor"], ["super_admin", "Super administrator"],
] as const;
export default function MemberRoleManager({ memberId, currentRole }: { memberId: string; currentRole: string }) {
  const {t}=useAdminLanguage();
  const [role, setRole] = useState(currentRole);
  const [savedRole, setSavedRole] = useState(currentRole);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/members/" + memberId + "/role", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t("Imeshindikana kusasisha jukumu.","Role could not be updated."));
      setSavedRole(role);
      setMessage(t("Jukumu limesasishwa. Mtumiaji lazima aingie tena ili ruhusa mpya zianze kutumika.","Role updated. The user must sign in again for the new access to take effect."));
    } catch (error) { setMessage(error instanceof Error ? t(error.message) : t("Imeshindikana kusasisha jukumu.","Role could not be updated.")); }
    finally { setBusy(false); }
  }
  return <div className="mt-5 rounded-xl border border-[var(--fpct-member-role-card-border)] bg-[var(--fpct-member-role-card-bg)] p-4">
    <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[var(--fpct-member-role-eyebrow)]">{t("Ufikiaji wa akaunti · Msimamizi mkuu pekee","Account access · Super administrator only")}</p>
    <div className="mt-3 flex flex-wrap items-end gap-3"><label className="min-w-[220px] flex-1"><span className="mb-1 block text-xs text-[var(--fpct-member-role-label)]">{t("Jukumu lililopangiwa","Assigned role")}</span><select value={role} onChange={e => setRole(e.target.value)} className="h-11 w-full rounded-lg border border-[var(--fpct-member-role-select-border)] bg-white px-3 text-sm">{roles.map(([value])=><option key={value} value={value}>{t(...roleLabels[value])}</option>)}</select></label><button type="button" disabled={busy || role===savedRole} onClick={save} className="h-11 rounded-lg bg-[var(--fpct-member-role-action)] px-4 text-sm font-semibold text-white disabled:opacity-40">{busy ? t("Inahifadhi…","Saving…") : t("Sasisha ruhusa","Update access")}</button></div>
    {message && <p role="status" className="mt-3 text-xs text-[var(--fpct-member-role-feedback)]">{message}</p>}
    <p className="mt-3 text-xs leading-5 text-[var(--fpct-member-role-guidance)]">{t("Majukumu hutoa ruhusa zilizowekwa mapema. Usimpe mtu ruhusa za juu isipokuwa awe na jukumu la kanisa lililoidhinishwa.","Roles grant predefined permissions. Never assign elevated access unless the person has an approved church responsibility.")}</p>
  </div>;
}
