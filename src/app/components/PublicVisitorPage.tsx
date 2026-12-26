"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type Language = "sw" | "en";
type ChurchSettings = {
  church_name: string;
  location: string;
  address_line: string | null;
  primary_contact_name: string | null;
  primary_contact_phone: string | null;
  secondary_contact_name: string | null;
  secondary_contact_phone: string | null;
  contact_email: string | null;
  whatsapp_phone: string | null;
  service_schedule_sw: string;
  service_schedule_en: string;
};

export default function PublicVisitorPage({ page }: { page: "visit" | "contact" }) {
  const pathname = usePathname();
  const routeLanguage: Language = pathname === "/en" || pathname.startsWith("/en/") ? "en" : "sw";
  const [language, setLanguage] = useState<Language>(routeLanguage);

  useEffect(() => {
    const change = (event: Event) => setLanguage((event as CustomEvent<Language>).detail);
    window.addEventListener("fpct-language-change", change);
    return () => window.removeEventListener("fpct-language-change", change);
  }, []);
  const localized = (path: string) => `/${language}${path === "/" ? "" : path}`;
  const [settings, setSettings] = useState<ChurchSettings | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/public/church-settings", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (active) setSettings(data?.settings ?? null);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  const primaryName = settings?.primary_contact_name || "Pastor Adam";
  const primaryPhone = settings?.whatsapp_phone || settings?.primary_contact_phone || "+255 767 932 997";
  const secondaryName = settings?.secondary_contact_name || (language === "sw" ? "Katibu wa kanisa" : "Church secretary");
  const secondaryPhone = settings?.secondary_contact_phone || "+255 747 413 520";
  const whatsapp = `https://wa.me/${primaryPhone.replace(/\D/g, "")}`;
  const directions = settings?.address_line
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings.address_line + ", " + settings.location + ", Tanzania")}`
    : null;

  if (page === "visit") return <main className="public-page">
    <section className="public-page-hero">
      <p>{language === "sw" ? "KARIBU FPCT ARARAT CITY CHURCH" : "YOU ARE WELCOME"}</p>
      <h1>{language === "sw" ? "Tunakukaribisha kusali pamoja nasi." : "We would love to welcome you."}</h1>
      <span>{settings?.location || "Singida, Tanzania"}</span>
    </section>
    <section className="section-wrap public-section visitor-info-grid">
      <article>
        <p className="visitor-eyebrow">{language === "sw" ? "MAHALI" : "LOCATION"}</p>
        <h2>{language === "sw" ? "Mahali pa kukutana" : "Where to find us"}</h2>
        <p>{settings?.address_line || (language === "sw" ? "Anwani kamili itathibitishwa. Wasiliana nasi kabla ya safari yako." : "The full street address has not been confirmed. Contact us before travelling.")}</p>
        {directions && <a className="button button-gold" href={directions} target="_blank" rel="noreferrer">{language === "sw" ? "Pata maelekezo" : "Get directions"}</a>}
      </article>
      <article>
        <p className="visitor-eyebrow">{language === "sw" ? "MUDA WA IBADA" : "GATHERING TIMES"}</p>
        <h2>{language === "sw" ? "Ratiba ya mikusanyiko" : "When we gather"}</h2>
        {settings?.[language === "sw" ? "service_schedule_sw" : "service_schedule_en"]
          ? <p className="whitespace-pre-line">{settings[language === "sw" ? "service_schedule_sw" : "service_schedule_en"]}</p>
          : <p>{language === "sw" ? "Ratiba haijathibitishwa kwa sasa. Tafadhali wasiliana nasi ili kupata muda sahihi kabla ya kuja." : "The gathering schedule is not currently confirmed. Please contact us for the correct time before visiting."}</p>}
      </article>
    </section>
    <section className="home-callout"><div className="section-wrap"><p>{language === "sw" ? "TUNGEFURAHI KUKUONA" : "WE WOULD BE GLAD TO HEAR FROM YOU"}</p><h2>{language === "sw" ? "Una swali kabla ya kutembelea?" : "Have a question before your visit?"}</h2><Link className="button button-gold" href={localized("/contact")}>{language === "sw" ? "Wasiliana nasi" : "Contact us"}</Link></div></section>
  </main>;

  return <main className="public-page">
    <section className="public-page-hero">
      <p>{language === "sw" ? "TUNGEFURAHI KUSIKIA KUTOKA KWAKO" : "LET'S CONNECT"}</p>
      <h1>{language === "sw" ? "Wasiliana nasi." : "Get in touch."}</h1>
      <span>{language === "sw" ? "Tuko tayari kukusaidia kupata taarifa za kanisa." : "We can help with questions about visiting and church life."}</span>
    </section>
    <section className="section-wrap public-section visitor-contact-grid">
      <article>
        <p className="visitor-eyebrow">{language === "sw" ? "MAWASILIANO YA KANISA" : "CHURCH CONTACT"}</p>
        <h2>{primaryName}</h2>
        <a href={`tel:${primaryPhone}`}>{primaryPhone}</a>
        <a className="button button-gold" href={whatsapp} target="_blank" rel="noreferrer">{language === "sw" ? "Tuma ujumbe WhatsApp" : "Message on WhatsApp"}</a>
        {settings?.contact_email && <a href={`mailto:${settings.contact_email}`}>{settings.contact_email}</a>}
      </article>
      <article>
        <p className="visitor-eyebrow">{language === "sw" ? "OFISI YA KANISA" : "CHURCH OFFICE"}</p>
        <h2>{secondaryName}</h2>
        <a href={`tel:${secondaryPhone}`}>{secondaryPhone}</a>
        <a className="button button-gold" href={`https://wa.me/${secondaryPhone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">WhatsApp</a>
      </article>
    </section>
    <p className="section-wrap visitor-privacy-note">{language === "sw" ? "Kwa sasa, tumia simu au WhatsApp kwa mawasiliano ya moja kwa moja. Usitume taarifa nyeti kupitia njia zisizo salama." : "For now, use phone or WhatsApp for direct contact. Do not send sensitive information through unsecured channels."}</p>
  </main>;
}
