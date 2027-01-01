"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import {useAdminLanguage} from "../AdminLanguage";

type Recipient = { id: string; recipient_email: string; display_name: string | null; is_active: boolean };
export default function MonthlyRecipients() {
  const {t}=useAdminLanguage();
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/reports/recipients", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Imeshindikana kupakia wapokeaji.","Could not load recipients."));
      setRecipients(data.recipients ?? []);
    } catch (e) { setError(e instanceof Error ? t(e.message) : t("Imeshindikana kupakia wapokeaji.","Could not load recipients.")); }
    finally { setLoading(false); }
  }, [t]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function addRecipient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/reports/recipients", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, displayName }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Imeshindikana kuongeza mpokeaji.","Could not add recipient."));
      setEmail(""); setDisplayName(""); setMessage(t("Mpokeaji amehifadhiwa. Ripoti za kila mwezi za uongozi zitatumwa kwenye anuani hii.","Recipient saved. Monthly leadership reports will include this address."));
      await load();
    } catch (e) { setError(e instanceof Error ? t(e.message) : t("Imeshindikana kuongeza mpokeaji.","Could not add recipient.")); }
    finally { setSaving(false); }
  }

  async function toggleRecipient(recipient: Recipient) {
    setBusyId(recipient.id); setError(""); setMessage("");
    try {
      const response = await fetch("/api/reports/recipients", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: recipient.id, isActive: !recipient.is_active }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Imeshindikana kusasisha mpokeaji.","Could not update recipient."));
      setRecipients(current => current.map(item => item.id === recipient.id ? data.recipient : item));
      setMessage(recipient.is_active ? t("Mpokeaji amesitishwa. Hakuna ripoti za kila mwezi zitakazotumwa tena kwenye anuani hii.","Recipient paused. No future monthly reports will be sent to this address.") : t("Mpokeaji amewezeshwa tena.","Recipient reactivated."));
    } catch (e) { setError(e instanceof Error ? t(e.message) : t("Imeshindikana kusasisha mpokeaji.","Could not update recipient.")); }
    finally { setBusyId(null); }
  }

  return (
    <section className="wm-panel wm-report-panel" aria-labelledby="monthly-recipient-title">
      <div className="wm-panel-heading"><div><h2 id="monthly-recipient-title">{t("Wapokeaji wa barua pepe za uongozi","Leadership email recipients")}</h2><p>{t("Simamia wanaopokea muhtasari wa kila mwezi wa uongozi wa kanisa. Mabadiliko yataanza kwenye ratiba inayofuata.","Manage who receives the monthly church-wide leadership summary. Changes take effect on the next scheduled run.")}</p></div><span className="wm-status wm-status-active">{recipients.filter(r => r.is_active).length} {t("hai","active")}</span></div>
      <form onSubmit={addRecipient} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,220px),1fr))",gap:10,alignItems:"end",marginBottom:18}}>
        <label style={{display:"grid",gap:6,fontSize:12,color:"var(--wm-muted,var(--fpct-report-recipient-muted))"}}>{t("Anwani ya barua pepe","Email address")}<input type="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} placeholder="kiongozi@kanisa.org" style={{minHeight:42,border:"1px solid var(--wm-border,var(--fpct-report-recipient-border))",borderRadius:8,padding:"9px 11px",background:"var(--wm-input,var(--fpct-report-recipient-input))",color:"inherit"}} /></label>
        <label style={{display:"grid",gap:6,fontSize:12,color:"var(--wm-muted,var(--fpct-report-recipient-muted))"}}>{t("Jina (si lazima)","Name (optional)")}<input value={displayName} maxLength={100} onChange={e=>setDisplayName(e.target.value)} placeholder={t("Uongozi wa kanisa","Church leadership")} style={{minHeight:42,border:"1px solid var(--wm-border,var(--fpct-report-recipient-border))",borderRadius:8,padding:"9px 11px",background:"var(--wm-input,var(--fpct-report-recipient-input))",color:"inherit"}} /></label>
        <button type="submit" disabled={saving} style={{minHeight:42,padding:"0 18px",border:0,borderRadius:8,background:"var(--fpct-report-recipient-action)",color:"var(--fpct-report-recipient-on-action)",fontWeight:650,cursor:saving?"wait":"pointer",opacity:saving?.65:1}}>{saving?t("Inahifadhi…","Saving…"):t("Ongeza mpokeaji","Add recipient")}</button>
      </form>
      {message&&<p role="status" style={{fontSize:13,color:"var(--fpct-report-recipient-success)",margin:"0 0 12px"}}>{message}</p>}
      {error&&<div role="alert" className="mb-3" style={{fontSize:13,color:"var(--fpct-report-recipient-error)"}}><p>{error}</p><button type="button" onClick={()=>void load()} className="mt-2 min-h-10 rounded border px-3 py-2 font-semibold">{t("Jaribu tena","Try again")}</button></div>}
      {loading?<p role="status" aria-live="polite" className="wm-empty-note">{t("Inapakia wapokeaji…","Loading recipients…")}</p>:!error&&recipients.length===0?<p className="wm-empty-note">{t("Hakuna wapokeaji wa uongozi waliowekwa. Ongeza angalau anuani moja ya barua pepe iliyoidhinishwa ili kuwezesha utumaji wa kila mwezi kwa kanisa.","No leadership recipients configured. Add at least one approved email address to activate church-wide monthly delivery.")}</p>:(
        <>
        <div className="divide-y sm:hidden" style={{borderTop:"1px solid var(--wm-border,var(--fpct-report-recipient-border))",borderBottom:"1px solid var(--wm-border,var(--fpct-report-recipient-border))"}}>{recipients.map(recipient=><article key={recipient.id} className="space-y-3 p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="break-all text-sm font-semibold">{recipient.display_name||recipient.recipient_email}</p>{recipient.display_name&&<p className="mt-1 break-all text-xs" style={{color:"var(--wm-muted,var(--fpct-report-recipient-muted))"}}>{recipient.recipient_email}</p>}</div><span className={recipient.is_active?"wm-status wm-status-active":"wm-status"}>{recipient.is_active?t("Hai","Active"):t("Imesitishwa","Paused")}</span></div><button type="button" disabled={busyId===recipient.id} onClick={()=>void toggleRecipient(recipient)} style={{minHeight:40,border:"1px solid var(--wm-border,var(--fpct-report-recipient-border))",borderRadius:7,padding:"6px 12px",background:"transparent",color:"inherit",cursor:"pointer"}}>{busyId===recipient.id?t("Inahifadhi…","Saving…"):recipient.is_active?t("Sitisha","Pause"):t("Washa tena","Reactivate")}</button></article>)}</div><div className="wm-table-wrap hidden sm:block"><table className="wm-table"><thead><tr><th>{t("Mpokeaji","Recipient")}</th><th>{t("Hali","Status")}</th><th>{t("Kitendo","Action")}</th></tr></thead><tbody>{recipients.map(recipient=><tr key={recipient.id}><td><strong>{recipient.display_name||recipient.recipient_email}</strong>{recipient.display_name&&<small>{recipient.recipient_email}</small>}</td><td><span className={recipient.is_active?"wm-status wm-status-active":"wm-status"}>{recipient.is_active?t("Hai","Active"):t("Imesitishwa","Paused")}</span></td><td><button type="button" disabled={busyId===recipient.id} onClick={()=>void toggleRecipient(recipient)} style={{border:"1px solid var(--wm-border,var(--fpct-report-recipient-border))",borderRadius:7,padding:"6px 10px",background:"transparent",color:"inherit",cursor:"pointer"}}>{busyId===recipient.id?t("Inahifadhi…","Saving…"):recipient.is_active?t("Sitisha","Pause"):t("Washa tena","Reactivate")}</button></td></tr>)}</tbody></table></div>
        </>
      )}
      <p className="wm-empty-note" style={{marginTop:14}}>{t("Watumiaji wenye ruhusa ya kusimamia wapokeaji wa ripoti pekee ndio wanaoweza kubadilisha orodha hii. Anuani zilizosimamishwa huhifadhiwa kwa ukaguzi na zinaweza kuwezeshwa tena.","Only users with report-recipient management permission can change this list. Paused addresses are retained for audit history and can be reactivated.")}</p>
    </section>
  );
}
