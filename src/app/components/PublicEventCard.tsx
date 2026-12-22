"use client";
import { useState } from "react";
type Language = "en" | "sw";
type Props = { event: { id: string; title: string; description: string | null; event_type: string; location: string | null; starts_at: string; registration_required: boolean; capacity?: number | null }; language: Language };
const eventTypes: Record<string, [string, string]> = { service: ["Ibada", "Service"], conference: ["Mkutano mkuu", "Conference"], fellowship: ["Ushirika", "Fellowship"], training: ["Mafunzo", "Training"], outreach: ["Uinjilisti", "Outreach"], youth: ["Vijana", "Youth"], children: ["Watoto", "Children"], general: ["Jumla", "General"] };
const serverMessages: Record<string, [string, string]> = {
  "This attendee is already registered for this event.": ["Mshiriki huyu tayari amesajiliwa kwa tukio hili.", "This attendee is already registered for this event."],
  "Registration is not available for this event.": ["Usajili wa tukio hili haupatikani kwa sasa.", "Registration is not available for this event."],
  "Provide a valid attendee name and contact details.": ["Weka jina sahihi la mshiriki na mawasiliano.", "Provide a valid attendee name and contact details."],
  "Provide a valid name and email address. An email address is required for waitlist offers.": ["Weka jina na anwani sahihi ya barua pepe. Barua pepe inahitajika kwa ofa za orodha ya kusubiri.", "Provide a valid name and email address. An email address is required for waitlist offers."],
  "This event is full. Please try joining the waitlist.": ["Tukio limejaa. Jaribu kujiunga na orodha ya kusubiri.", "This event is full. Please try joining the waitlist."],
  "A place is available. Please register normally.": ["Nafasi inapatikana. Tafadhali jisajili kama kawaida.", "A place is available. Please register normally."],
  "Registration is closed.": ["Usajili umefungwa.", "Registration is closed."],
  "An email address is required to receive a waitlist offer.": ["Anwani ya barua pepe inahitajika ili kupokea ofa ya nafasi.", "An email address is required to receive a waitlist offer."],
  "Invalid confirmation link.": ["Kiungo cha uthibitisho si sahihi.", "Invalid confirmation link."],
  "Registration could not be completed.": ["Usajili haukukamilika.", "Registration could not be completed."],
  "This event does not have a waitlist.": ["Tukio hili halina orodha ya kusubiri.", "This event does not have a waitlist."],
  "This attendee is already registered or on the waitlist.": ["Mshiriki huyu tayari amesajiliwa au yuko kwenye orodha ya kusubiri.", "This attendee is already registered or on the waitlist."],
};
export default function PublicEventCard({ event, language }: Props) {
  const sw = language === "sw";
  const t = (swText: string, enText: string) => sw ? swText : enText;
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [full, setFull] = useState(false);
  async function send(form: FormData, action: "register" | "waitlist") {
    setBusy(true); setMessage("");
    try {
      const url = "/api/public/events/" + event.id + (action === "waitlist" ? "/waitlist" : "/registrations");
      const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: form.get("name"), phone: form.get("phone"), email: form.get("email") }) });
      const result = await response.json();
      if (response.ok) { setMessage(action === "waitlist" ? t("Umeongezwa kwenye orodha ya kusubiri. Nafasi ikipatikana tutakutumia ofa ya saa 24.", "You are on the waitlist. If a place opens, we will send a 24-hour confirmation offer.") : t("Usajili umepokelewa. Tunatazamia kukuona.", "Registration received. We look forward to seeing you.")); setOpen(false); }
      else if (result.error === "EVENT_FULL") { setFull(true); setMessage(t("Tukio limejaa. Unaweza kujiunga na orodha ya kusubiri.", "This event is full. You can join the waitlist.")); }
      else setMessage(serverMessages[result.error]?.[sw ? 0 : 1] ?? t("Ombi halikukamilika. Hakiki taarifa zako na ujaribu tena.", "The request could not be completed. Check your details and try again."));
    } catch { setMessage(t("Hitilafu ya muunganisho. Tafadhali jaribu tena.", "Connection error. Please try again.")); }
    finally { setBusy(false); }
  }
  async function register(form: FormData) { await send(form, "register"); }
  async function waitlist(form: FormData) { await send(form, "waitlist"); }
  const starts = new Date(event.starts_at);
  const date = new Intl.DateTimeFormat(sw ? "sw-TZ" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Dar_es_Salaam" }).format(starts);
  const time = new Intl.DateTimeFormat(sw ? "sw-TZ" : "en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Dar_es_Salaam" }).format(starts);
  return <article className="border border-[#e1e3dc] bg-white p-6"><p className="text-[10px] uppercase tracking-[.18em] text-[#a18450]">{eventTypes[event.event_type]?.[sw ? 0 : 1] ?? event.event_type} · {date}</p><h3 className="mt-3 font-serif text-2xl text-[#263b30]">{event.title}</h3><p className="mt-2 text-sm text-[#6c766e]">{time} · {event.location || t("Mahali patatangazwa baadaye", "Location to be announced")}</p>{event.description && <p className="mt-3 whitespace-pre-line text-sm leading-6 text-[#6c766e]">{event.description}</p>}{event.registration_required && <><button type="button" onClick={() => setOpen(!open)} className="mt-5 border border-[#263b30] px-4 py-2 text-xs font-semibold text-[#263b30]">{open ? t("Funga usajili", "Close registration") : full ? t("Jiunge na orodha ya kusubiri", "Join the waitlist") : t("Jisajili kwenye tukio hili", "Register for this event")}</button>{open && <form action={full ? waitlist : register} className="mt-4 grid gap-2"><input required name="name" maxLength={160} minLength={2} placeholder={t("Jina lako kamili", "Your full name")} className="border border-[#e1e3dc] p-2 text-sm"/><input name="phone" type="tel" maxLength={40} placeholder={t("Namba ya simu", "Phone number")} className="border border-[#e1e3dc] p-2 text-sm"/><input name="email" type="email" maxLength={254} required={full} placeholder={full ? t("Barua pepe (inahitajika kwa orodha ya kusubiri)", "Email address (required for waitlist)") : t("Barua pepe", "Email address")} className="border border-[#e1e3dc] p-2 text-sm"/><p className="text-xs text-[#899188]">{t("Barua pepe halali inahitajika kwa ofa za orodha ya kusubiri. Namba ya simu ni hiari.", "A valid email address is required for waitlist offers. A phone number is optional.")}</p><button disabled={busy} className="bg-[#263b30] px-4 py-2 text-xs text-white">{busy ? t("Inawasilisha...", "Submitting...") : full ? t("Jiunge na orodha", "Join waitlist") : t("Thibitisha usajili", "Confirm registration")}</button></form>}</>}{message && <p role="status" className="mt-3 text-xs text-[#41634a]">{message}</p>}</article>;
}
