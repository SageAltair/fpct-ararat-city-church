"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import {useAdminLanguage} from "@/app/admin/AdminLanguage";

const field = "mt-2 w-full border border-[#dfe3dc] bg-white px-3.5 py-3 text-sm outline-none focus:border-[#315b46]";
const label = "block text-xs font-semibold uppercase tracking-[.12em] text-[#68736b]";

export function VisitorFollowUpForm({ visitorId, canContact }: { visitorId: string; canContact: boolean }) {
  const router = useRouter();
  const {t}=useAdminLanguage();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setSaving(true); setMessage("");
    try {
      const response = await fetch("/api/visitors/" + visitorId + "/follow-ups", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: form.get("channel"), outcome: form.get("outcome"),
          summary: form.get("summary"), nextFollowUpAt: form.get("nextFollowUpAt") || null,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? t("Imeshindikana kuhifadhi ufuatiliaji.","Follow-up could not be saved."));
      formElement.reset();
      setMessage(t("Ufuatiliaji umerekodiwa.","Follow-up recorded."));
      router.refresh();
    } catch (error) { setMessage(error instanceof Error ? t(error.message) : t("Imeshindikana kuhifadhi ufuatiliaji.","Follow-up could not be saved.")); }
    finally { setSaving(false); }
  }
  return <form onSubmit={submit} className="space-y-4">
    {!canContact && <p className="border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">{t("Hakuna ruhusa ya mawasiliano iliyorekodiwa. Ufuatiliaji wa ana kwa ana pekee unaweza kurekodiwa hadi mgeni akubali kupigiwa simu au kutumiwa ujumbe.","No contact permission is recorded. Only an in-person follow-up can be logged until the visitor agrees to calls or messages.")}</p>}
    <div className="grid gap-4 sm:grid-cols-2">
      <label className={label}>{t("Njia ya mawasiliano","Contact method")}<select name="channel" className={field}><option value="in_person">{t("Ana kwa ana","In person")}</option><option value="phone" disabled={!canContact}>{t("Simu","Phone call")}</option><option value="whatsapp" disabled={!canContact}>WhatsApp</option><option value="email" disabled={!canContact}>{t("Barua pepe","Email")}</option><option value="other" disabled={!canContact}>{t("Nyingine","Other")}</option></select></label>
      <label className={label}>{t("Matokeo","Outcome")}<select name="outcome" className={field}><option value="reached">{t("Amepatikana","Reached")}</option><option value="no_answer">{t("Hakujibu","No answer")}</option><option value="message_left">{t("Ujumbe umeachwa","Message left")}</option><option value="invited">{t("Amealikwa ibadani / kwenye kikundi","Invited to service / group")}</option><option value="needs_pastoral_care">{t("Anahitaji malezi ya kichungaji","Needs pastoral care")}</option><option value="other">{t("Nyingine","Other")}</option></select></label>
      <label className={label + " sm:col-span-2"}>{t("Muhtasari wa mawasiliano *","Contact summary *")}<textarea name="summary" required minLength={2} maxLength={1000} rows={3} className={field} placeholder={t("Rekodi matokeo na hatua inayofuata iliyokubaliwa. Epuka taarifa za siri za ushauri nasaha.","Record the outcome and agreed next step. Avoid confidential counselling details.")}/></label>
      <label className={label}>{t("Tarehe ya ufuatiliaji unaofuata","Next follow-up date")}<input name="nextFollowUpAt" type="date" className={field}/></label>
    </div>
    {message && <p role="status" className="text-xs text-[#536b58]">{message}</p>}
    <button disabled={saving} className="bg-[#173d30] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving…" : t("Rekodi ufuatiliaji","Record follow-up")}</button>
  </form>;
}
