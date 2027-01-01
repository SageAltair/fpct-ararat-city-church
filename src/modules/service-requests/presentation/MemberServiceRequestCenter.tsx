"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type RequestItem = {
  id: string; request_number: string; request_type: string; subject: string; details: string;
  preferred_date: string | null; confidentiality: string; status: string;
  decision_note: string | null; created_at: string; updated_at: string;
  reviewed_at: string | null; completed_at: string | null; cancelled_at: string | null;
};
type Props = { requests: RequestItem[]; totalRequests: number; currentPage: number; totalPages: number; language?: "sw" | "en"; initialRequestType?: string };

const types: Record<string, [string, string]> = {
  baptism: ["Ubatizo", "Baptism"], child_dedication: ["Kuweka wakfu mtoto", "Child dedication"],
  wedding: ["Ndoa", "Wedding"], membership_certificate: ["Cheti cha ushirika", "Membership certificate"],
  membership_letter: ["Barua ya utambulisho", "Membership letter"], counselling: ["Ushauri wa kichungaji", "Pastoral counselling"],
  pastoral_visit: ["Ziara ya kichungaji", "Pastoral visit"], benevolence: ["Msaada wa mahitaji", "Benevolence support"],
  ministry_join: ["Kujiunga na huduma", "Join a ministry"], membership_correction: ["Marekebisho ya taarifa za ushirika", "Membership record correction"], other: ["Ombi jingine", "Other"],
};

const tones: Record<string, string> = {
  submitted: "bg-[#f5f1e7] text-[#80683d]", under_review: "bg-[#edf3f5] text-[#456a7b]",
  approved: "bg-[#eaf2e9] text-[#42674a]", declined: "bg-[#f7ece9] text-[#92574c]",
  completed: "bg-[#eaf2e9] text-[#42674a]", cancelled: "bg-[#f0f0ed] text-[#727970]",
};

export default function MemberServiceRequestCenter({ requests, totalRequests, currentPage, totalPages, language = "sw", initialRequestType }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);
  const en = language === "en";
  const t = (sw: string, english: string) => en ? english : sw;
  const todayParts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const today = `${todayParts.find(part => part.type === "year")?.value}-${todayParts.find(part => part.type === "month")?.value}-${todayParts.find(part => part.type === "day")?.value}`;
  const statusLabels: Record<string, string> = {
    submitted: t("Imepokelewa", "Received"), under_review: t("Inapitiwa", "Under review"),
    approved: t("Imeidhinishwa", "Approved"), declined: t("Haijaidhinishwa", "Not approved"),
    completed: t("Imekamilika", "Completed"), cancelled: t("Imeghairiwa", "Cancelled"),
  };
  const pageHref = (page: number) => "/member/requests?" + new URLSearchParams({ ...(initialRequestType ? { type: initialRequestType } : {}), page: String(page) }).toString();
  const date = (value: string | null) => {
    if (!value) return null;
    const normalized = value.length === 10 && value[4] === "-" ? value + "T12:00:00" : value;
    return new Date(normalized).toLocaleDateString(en ? "en-TZ" : "sw-TZ", {
      day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Dar_es_Salaam",
    });
  };

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setBusy(true); setMessage(""); setMessageError(false);
    try {
      const response = await fetch("/api/service-requests", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestType: f.get("requestType"), subject: f.get("subject"), details: f.get("details"),
          preferredDate: f.get("preferredDate") || null, confidential: f.get("confidential") === "on",
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t("Ombi halikuweza kutumwa.", "The request could not be submitted."));
      form.reset();
      setMessage(t("Ombi lako limetumwa. Namba ya ufuatiliaji: ", "Your request was submitted. Tracking number: ") + data.request.request_number);
      router.push(pageHref(1));
    } catch (error) {
      setMessageError(true);
      setMessage(error instanceof Error ? error.message : t("Ombi halikuweza kutumwa.", "The request could not be submitted."));
    } finally { setBusy(false); }
  }

  async function cancel(id: string) {
    if (!window.confirm(t("Unataka kughairi ombi hili?", "Cancel this request?"))) return;
    setBusy(true); setMessage(""); setMessageError(false);
    try {
      const response = await fetch("/api/service-requests/" + id, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "cancelled" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t("Ombi halikuweza kughairiwa.", "The request could not be cancelled."));
      setMessage(t("Ombi limeghairiwa.", "The request was cancelled."));
      router.refresh();
    } catch (error) {
      setMessageError(true);
      setMessage(error instanceof Error ? error.message : t("Ombi halikuweza kughairiwa.", "The request could not be cancelled."));
    } finally { setBusy(false); }
  }

  function Progress({ item }: { item: RequestItem }) {
    const steps = [
      { key: "submitted", label: t("Imepokelewa", "Received"), at: item.created_at },
      { key: "under_review", label: t("Inapitiwa", "Under review"), at: item.reviewed_at },
      { key: "approved", label: t("Imeidhinishwa", "Approved"), at: item.status === "approved" || item.status === "completed" ? item.reviewed_at : null },
      { key: "completed", label: t("Imekamilika", "Completed"), at: item.completed_at },
    ];
    const terminal = item.status === "declined" || item.status === "cancelled";
    const activeIndex = item.status === "completed" ? 3 : item.status === "approved" ? 2 :
      item.status === "under_review" ? 1 : 0;
    return (
      <div className="mt-5 border-t border-[#edf0ea] pt-4">
        <p className="mb-3 text-[10px] font-bold uppercase tracking-[.16em] text-[#899188]">{t("Hatua za ombi", "Request progress")}</p>
        {terminal ? (
          <ol className="flex flex-wrap gap-x-8 gap-y-3">
            <li className="flex items-start gap-2">
              <span className="mt-1 h-2.5 w-2.5 rounded-full bg-[#587b60]" />
              <div><p className="text-xs font-semibold text-[#405b46]">{t("Imepokelewa", "Received")}</p>
                <p className="mt-1 text-[10px] text-[#899188]">{date(item.created_at)}</p></div>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1 h-2.5 w-2.5 rounded-full bg-[#a46a5d]" />
              <div><p className="text-xs font-semibold">{statusLabels[item.status]}</p>
                <p className="mt-1 text-[10px] text-[#899188]">{item.cancelled_at ? date(item.cancelled_at) : item.reviewed_at ? date(item.reviewed_at) : date(item.updated_at)}</p>
              </div>
            </li>
          </ol>
        ) : (
          <ol className="grid gap-3 sm:grid-cols-4">
            {steps.map((step, index) => {
              const reached = index <= activeIndex;
              const timestamp = step.key === "under_review" && index < activeIndex
                ? item.reviewed_at : step.at;
              return <li key={step.key} className="flex items-start gap-2">
                <span className={"mt-1 h-2.5 w-2.5 shrink-0 rounded-full " + (reached ? "bg-[#587b60]" : "bg-[#dfe4dc]")} />
                <div><p className={"text-xs font-semibold " + (reached ? "text-[#405b46]" : "text-[#9ba29a]")}>{step.label}</p>
                  {reached && timestamp && <p className="mt-1 text-[10px] text-[#899188]">{date(timestamp)}</p>}
                </div>
              </li>;
            })}
          </ol>
        )}
      </div>
    );
  }

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="rounded-2xl border border-[#e1e3dc] bg-white p-5 sm:p-7">
        <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#a18450]">{t("OMBI JIPYA", "NEW REQUEST")}</p>
        <h2 className="mt-2 font-serif text-2xl">{t("Unahitaji huduma gani?", "What do you need help with?")}</h2>
        <p className="mt-2 text-sm leading-6 text-[#6c766e]">{t("Chagua huduma na eleza unachohitaji. Utaweza kufuatilia hatua ya ombi lako hapa.", "Choose a service and explain what you need. You can follow its progress here.")}</p>
        {initialRequestType === "membership_correction" && <p className="mt-4 rounded-lg border border-[#e5dfcf] bg-[#faf8f1] p-3 text-xs leading-5 text-[#6b624d]">{t("Taja sehemu ya taarifa inayohitaji kusahihishwa, taarifa sahihi na sababu ya marekebisho. Ombi hili ni la siri na litaonekana kwa mchungaji au msimamizi mkuu pekee. Taarifa rasmi haitabadilishwa moja kwa moja.", "Identify the record field to correct, the accurate information and the reason. This request is confidential and visible only to the pastor or super administrator. Your official record will not change automatically.")}</p>}
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block"><span className="mb-1.5 block text-xs font-semibold text-[#59675d]">{t("Aina ya huduma", "Request type")}</span>
            <select name="requestType" required defaultValue={initialRequestType || "baptism"} className="w-full rounded-lg border border-[#dfe4dc] bg-white px-3 py-3 text-sm">
              {Object.entries(types).map(([value, label]) => <option key={value} value={value}>{t(label[0], label[1])}</option>)}
            </select>
          </label>
          <label className="block"><span className="mb-1.5 block text-xs font-semibold text-[#59675d]">{t("Kichwa cha ombi", "Subject")}</span>
            <input name="subject" required minLength={3} maxLength={160} placeholder={t("Kwa kifupi, unahitaji nini?", "Briefly, what do you need?")} className="w-full rounded-lg border border-[#dfe4dc] px-3 py-3 text-sm" />
          </label>
          <label className="block"><span className="mb-1.5 block text-xs font-semibold text-[#59675d]">{t("Maelezo", "Details")}</span>
            <textarea name="details" required minLength={10} maxLength={5000} rows={5} placeholder={t("Toa maelezo muhimu yatakayosaidia kanisa kushughulikia ombi lako.", "Share the details the church needs to process your request.")} className="w-full rounded-lg border border-[#dfe4dc] px-3 py-3 text-sm" />
          </label>
          <label className="block"><span className="mb-1.5 block text-xs font-semibold text-[#59675d]">{t("Tarehe unayopendelea (hiari)", "Preferred date (optional)")}</span>
            <input name="preferredDate" type="date" min={today} className="w-full rounded-lg border border-[#dfe4dc] px-3 py-3 text-sm" />
          </label>
          <label className="flex items-start gap-3 rounded-lg border border-[#e1e3dc] p-3 text-xs leading-5 text-[#68746b]">
            <input type="checkbox" name="confidential" className="mt-1" />
            <span><strong className="block text-[#405347]">{t("Hifadhi ombi hili kwa faragha", "Keep this request confidential")}</strong>
              {t("Marekebisho ya taarifa za ushirika, maombi ya ushauri, ziara na msaada huonekana kwa mchungaji na msimamizi mkuu pekee.", "Membership corrections, counselling, pastoral visit and benevolence requests are visible only to the pastor and super administrator.")}</span>
          </label>
          <button disabled={busy} className="w-full rounded-lg bg-[#173d30] px-5 py-3.5 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? t("Inatuma…", "Submitting…") : t("Tuma ombi", "Submit request")}
          </button>
          {message && <p role={messageError ? "alert" : "status"} className={"text-sm leading-6 " + (messageError ? "text-[#92574c]" : "text-[#41634a]")}>{message}</p>}
        </form>
      </section>

      <section>
        <div className="flex items-end justify-between gap-3">
          <div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#a18450]">{t("UFUATILIAJI", "TRACKING")}</p>
            <h2 className="mt-2 font-serif text-2xl">{t("Maombi yangu", "My requests")}</h2></div>
          <span className="text-xs text-[#7b847c]">{totalRequests} {t("jumla", "total")}</span>
        </div>
        <div className="mt-5 space-y-3">
          {requests.map(item => (
            <article key={item.id} className="rounded-2xl border border-[#e1e3dc] bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><p className="text-[10px] font-semibold tracking-wider text-[#a18450]">{item.request_number}</p>
                  <h3 className="mt-1 min-w-0 font-serif text-xl [overflow-wrap:anywhere]">{item.subject}</h3></div>
                <span className={"rounded-full px-3 py-1 text-[10px] font-semibold " + (tones[item.status] || tones.submitted)}>{statusLabels[item.status] || item.status}</span>
              </div>
              <p className="mt-2 text-xs text-[#7b847c]">{types[item.request_type] ? t(...types[item.request_type]) : item.request_type} · {date(item.created_at)}</p>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#647067]">{item.details}</p>
              {item.preferred_date && <p className="mt-2 text-xs text-[#7b847c]">{t("Tarehe iliyopendekezwa:", "Preferred date:")} {date(item.preferred_date)}</p>}
              <Progress item={item} />
              {item.decision_note && <div className="mt-4 rounded-lg border-l-2 border-[#b9c6b7] bg-[#f7f8f5] p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#8a754e]">{t("Ujumbe kutoka kanisani", "Message from the church")}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#59675d]">{item.decision_note}</p>
              </div>}
              {["submitted", "under_review"].includes(item.status) && <button type="button" disabled={busy} onClick={() => void cancel(item.id)}
                className="mt-4 text-xs font-semibold text-[#92574c] underline underline-offset-4 disabled:opacity-40">{t("Ghairi ombi", "Cancel request")}</button>}
            </article>
          ))}
          {requests.length === 0 && <div className="rounded-2xl border border-dashed border-[#d7ded5] bg-white p-8 text-center">
            <p className="font-serif text-xl">{t("Bado hujatuma ombi", "No requests submitted yet")}</p>
            <p className="mt-2 text-sm text-[#7b847c]">{t("Ombi lako la kwanza litaonekana hapa pamoja na hatua zake.", "Your first request and its progress will appear here.")}</p>
          </div>}
          {totalPages > 1 && <nav aria-label={t("Kurasa za maombi", "Request pages")} className="flex items-center justify-between gap-3 rounded-xl border border-[#e1e3dc] bg-white px-4 py-3">
            {currentPage > 1 ? <Link href={pageHref(currentPage - 1)} className="text-xs font-semibold text-[#405b46] underline underline-offset-4">{t("Zilizotangulia", "Previous")}</Link> : <span className="text-xs text-[#a0a69f]">{t("Zilizotangulia", "Previous")}</span>}
            <span className="text-xs text-[#7b847c]">{t("Ukurasa", "Page")} {currentPage} / {totalPages}</span>
            {currentPage < totalPages ? <Link href={pageHref(currentPage + 1)} className="text-xs font-semibold text-[#405b46] underline underline-offset-4">{t("Zinazofuata", "Next")}</Link> : <span className="text-xs text-[#a0a69f]">{t("Zinazofuata", "Next")}</span>}
          </nav>}
        </div>
      </section>
    </div>
  );
}
