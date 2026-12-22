"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
type Language = "en" | "sw";
const translations: Record<string, [string, string]> = {
  "Event not found.": ["Tukio halijapatikana.", "Event not found."],
  "Invalid confirmation link.": ["Kiungo cha uthibitisho si sahihi.", "Invalid confirmation link."],
  "This event is no longer available.": ["Tukio hili halipatikani tena.", "This event is no longer available."],
  "This offer has expired or is no longer valid.": ["Nafasi hii imeisha muda au si halali tena.", "This offer has expired or is no longer valid."],
  "Waitlist request could not be completed.": ["Ombi la orodha ya kusubiri halikukamilika.", "Waitlist request could not be completed."],
};
export default function WaitlistConfirmation() {
  const params = useSearchParams();
  const [language, setLanguage] = useState<Language>("sw");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const t = (sw: string, en: string) => language === "sw" ? sw : en;
  useEffect(() => {
    const update = (event?: Event) => {
      const detail = event instanceof CustomEvent ? event.detail : document.documentElement.lang;
      setLanguage(typeof detail === "string" && detail.startsWith("en") ? "en" : "sw");
    };
    update();
    window.addEventListener("fpct-language-change", update);
    return () => window.removeEventListener("fpct-language-change", update);
  }, []);
  async function confirm() {
    const event = params.get("event"), token = params.get("token");
    if (!event || !token) { setMessage(t("Kiungo cha uthibitisho hakijakamilika.", "This confirmation link is incomplete.")); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/public/events/" + encodeURIComponent(event) + "/waitlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "confirm", token }) });
      const result = await response.json();
      if (response.ok) setMessage(t("Nafasi yako imethibitishwa. Tunatazamia kukuona.", "Your place is confirmed. We look forward to seeing you."));
      else setMessage(translations[result.error]?.[language === "sw" ? 0 : 1] ?? t("Nafasi hii haikuweza kuthibitishwa.", "This offer could not be confirmed."));
    } catch { setMessage(t("Hitilafu ya muunganisho. Tafadhali jaribu tena.", "Connection error. Please try again.")); }
    finally { setBusy(false); }
  }
  return <main className="min-h-screen bg-[#f6f6f2] px-5 py-16 text-[#263b30]"><div className="mx-auto max-w-xl border border-[#e1e3dc] bg-white p-8"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">FPCT ARARAT CITY CHURCH · SINGIDA</p><h1 className="mt-5 font-serif text-3xl">{t("Thibitisha nafasi yako kwenye tukio", "Confirm your event place")}</h1><p className="mt-3 text-sm leading-6 text-[#6c766e]">{t("Thibitisha ndani ya saa 24. Nafasi ya ofa iliyoisha muda hutolewa kwa mtu anayefuata kwenye orodha ya kusubiri.", "Confirm within the 24-hour reservation window. An expired offer is released to the next person on the waitlist.")}</p><button type="button" onClick={() => void confirm()} disabled={busy} className="mt-7 bg-[#173d30] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? t("Inathibitisha...", "Confirming...") : t("Thibitisha nafasi yangu", "Confirm my place")}</button>{message && <p role="status" className="mt-4 text-sm">{message}</p>}</div></main>;
}
