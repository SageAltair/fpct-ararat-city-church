"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminLanguage } from "@/app/admin/AdminLanguage";

const field = "mt-2 w-full border border-[#dfe3dc] bg-white px-3.5 py-3 text-sm text-[#243b30] outline-none focus:border-[#315b46]";
const label = "block text-xs font-semibold uppercase tracking-[.12em] text-[#68736b]";

export function VisitorForm() {
  const router = useRouter();
  const { t } = useAdminLanguage();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    const phoneNumber = value("phoneNumber");
    const email = value("email");
    setError("");
    if (!phoneNumber && !email) {
      setError(t("Weka nambari ya simu au barua pepe ili tuweze kumfuatilia mgeni.", "Provide a phone number or email address so the church can follow up with this visitor."));
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/visitors", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: value("firstName"), lastName: value("lastName"),
          phoneNumber: phoneNumber || undefined, email: email || undefined,
          visitDate: value("visitDate") || undefined, source: value("source"),
          firstVisit: value("firstVisit") === "true", preferredLocale: value("preferredLocale"),
          consentToContact: form.get("consentToContact") === "on", notes: value("notes") || undefined,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? result.errors?.join(" ") ?? t("Imeshindikana kumsajili mgeni.", "Visitor could not be registered."));
      router.push("/admin/visitors/" + result.visitor.id);
      router.refresh();
    } catch (e) { setError(e instanceof Error ? t(e.message) : t("Imeshindikana kumsajili mgeni.","Visitor could not be registered.")); }
    finally { setSaving(false); }
  }
  return <form onSubmit={submit} className="space-y-7">
    <section><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">{t("01 / Taarifa za mgeni", "01 / Visitor details")}</p><h2 className="mt-1 font-serif text-2xl text-[#203b30]">{t("Mkaribishe vizuri", "Welcome them well")}</h2>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <label className={label}>{t("Jina la kwanza *", "First name *")}<input name="firstName" required maxLength={80} className={field}/></label>
        <label className={label}>{t("Jina la ukoo *", "Last name *")}<input name="lastName" required maxLength={80} className={field}/></label>
        <label className={label}>{t("Nambari ya simu", "Phone number")}<input name="phoneNumber" type="tel" maxLength={32} placeholder="+255..." className={field}/></label>
        <label className={label}>{t("Barua pepe", "Email address")}<input name="email" type="email" maxLength={254} className={field}/></label>
        <label className={label}>{t("Tarehe ya kutembelea", "Visit date")}<input name="visitDate" type="date" className={field}/></label>
        <label className={label}>{t("Alipataje mawasiliano na kanisa?", "How did they connect?")}<select name="source" className={field}><option value="sunday_service">{t("Ibada ya Jumapili", "Sunday service")}</option><option value="event">{t("Tukio la kanisa", "Church event")}</option><option value="website">{t("Tovuti", "Website")}</option><option value="invitation">{t("Mwaliko binafsi", "Personal invitation")}</option><option value="community_outreach">{t("Uinjilisti kwa jamii", "Community outreach")}</option><option value="other">{t("Nyingine", "Other")}</option></select></label>
        <label className={label}>{t("Aina ya ziara", "Visit type")}<select name="firstVisit" className={field}><option value="true">{t("Ziara ya kwanza", "First visit")}</option><option value="false">{t("Mgeni anayerejea", "Returning visitor")}</option></select></label>
        <label className={label}>{t("Lugha anayopendelea", "Preferred language")}<select name="preferredLocale" className={field}><option value="sw">{t("Kiswahili","Swahili")}</option><option value="en">{t("Kiingereza","English")}</option></select></label>
      </div>
    </section>
    <section className="border-t border-[#e6e8e2] pt-6"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">{t("02 / Ruhusa ya ufuatiliaji", "02 / Follow-up permission")}</p>
      <label className="mt-4 flex items-start gap-3 text-sm leading-6 text-[#435448]"><input type="checkbox" name="consentToContact" className="mt-1 h-4 w-4 accent-[#173d30]"/>{t("Mgeni amekubali kuwasiliana naye kwa ajili ya ufuatiliaji. Usiweke tiki bila ruhusa yake.", "The visitor has agreed to be contacted by the church for follow-up. Do not tick without permission.")}</label>
      <label className={label + " mt-5"}>{t("Maelezo ya ndani (si lazima)", "Internal note (optional)")}<textarea name="notes" rows={3} maxLength={1000} className={field} placeholder={t("Andika maelezo mafupi. Usiweke hapa taarifa za siri za ushauri au maombi.", "Keep notes brief. Do not record confidential counselling or prayer details here.")}/></label>
    </section>
    {error && <p role="alert" className="border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#e6e8e2] pt-6"><p className="max-w-md text-xs leading-5 text-[#7b847c]">{t("Kusanya taarifa za mawasiliano zinazohitajika kwa ajili ya huduma pekee. Simu na ujumbe wa ufuatiliaji vinahitaji ruhusa.", "Collect only the contact details needed for care. Follow-up calls and messages require permission.")}</p><button disabled={saving} className="bg-[#173d30] px-7 py-3.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? t("Inahifadhi?", "Saving?") : t("Sajili mgeni", "Register visitor")}</button></div>
  </form>;
}
