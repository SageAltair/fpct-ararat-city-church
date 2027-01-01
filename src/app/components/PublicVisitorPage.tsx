"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import ChurchSchedule from "./ChurchSchedule";
import PublicEventCard from "./PublicEventCard";

type Language = "sw" | "en";
type PublicEvent = { id: string; title: string; description: string | null; event_type: string; location: string | null; starts_at: string; registration_required: boolean; is_upcoming: boolean };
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
  const [settings, setSettings] = useState<ChurchSettings | null>(null);
  const [events, setEvents] = useState<PublicEvent[]>([]);

  useEffect(() => {
    const change = (event: Event) => setLanguage((event as CustomEvent<Language>).detail);
    window.addEventListener("fpct-language-change", change);
    return () => window.removeEventListener("fpct-language-change", change);
  }, []);

  const localized = (path: string) => `/${language}${path === "/" ? "" : path}`;

  useEffect(() => {
    let active = true;
    fetch("/api/public/church-settings", { cache: "no-store" })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (active) setSettings(data?.settings ?? null); })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/public/events")
      .then(response => response.ok ? response.json() : { events: [] })
      .then(data => { if (active) setEvents(Array.isArray(data.events) ? data.events : []); })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  const upcomingEvents = events
    .filter(event => event.is_upcoming)
    .sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at));
  const primaryPhone = settings?.whatsapp_phone || settings?.primary_contact_phone || null;
  const secondaryPhone = settings?.secondary_contact_phone || null;
  const primaryName = settings?.primary_contact_name || (primaryPhone ? (language === "sw" ? "Mawasiliano ya kanisa" : "Church contact") : null);
  const secondaryName = settings?.secondary_contact_name;
  const hasContactDetails = Boolean(primaryName || primaryPhone || secondaryName || secondaryPhone || settings?.contact_email);
  const mapAddress = settings?.address_line?.trim();
  const mapHref = mapAddress
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([mapAddress, settings?.location || "Singida, Tanzania"].join(", "))}`
    : null;

  if (page === "visit") return <main className="public-page">
    <section className="public-page-hero">
      <p>{language === "sw" ? "KARIBU FPCT ARARAT CITY CHURCH" : "YOU ARE WELCOME"}</p>
      <h1>{language === "sw" ? "Tunakukaribisha kusali pamoja nasi." : "We would love to welcome you."}</h1>
      <span>{settings?.location || "Singida, Tanzania"}</span>
      {mapAddress && <div className="visit-address">
        <p className="visitor-eyebrow">{language === "sw" ? "ANWANI" : "CHURCH ADDRESS"}</p>
        <address>{mapAddress}</address>
        {mapHref && <a href={mapHref} target="_blank" rel="noreferrer">{language === "sw" ? "Pata maelekezo" : "Get directions"}</a>}
      </div>}
    </section>
    <section className="section-wrap visit-weekly-section" id="weekly-gatherings"><ChurchSchedule language={language}/></section>
    <section className="section-wrap visit-calendar-section" id="church-calendar">
      <div className="visit-calendar-heading"><p className="visitor-eyebrow">{language === "sw" ? "KALENDA YA KANISA" : "CHURCH CALENDAR"}</p><h2>{language === "sw" ? "Matukio yajayo" : "Upcoming activities"}</h2><p>{language === "sw" ? "Angalia mikutano na matukio yaliyotangazwa na kanisa." : "See gatherings and events officially announced by the church."}</p></div>
      {upcomingEvents.length
        ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{upcomingEvents.map(event => <PublicEventCard key={event.id} event={event} language={language}/>)}</div>
        : <p className="visit-calendar-empty">{language === "sw" ? "Hakuna tukio maalum lililotangazwa kwa sasa. Ratiba ya mikusanyiko ya kila wiki imeonyeshwa hapo juu." : "No special events have been announced yet. Our regular weekly gathering schedule is shown above."}</p>}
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
      {primaryName || primaryPhone || settings?.contact_email ? <article>
        <p className="visitor-eyebrow">{language === "sw" ? "MAWASILIANO YA KANISA" : "CHURCH CONTACT"}</p>
        {primaryName && <h2>{primaryName}</h2>}
        {primaryPhone && <a href={`tel:${primaryPhone}`}>{primaryPhone}</a>}
        {primaryPhone && <a className="button button-gold" href={`https://wa.me/${primaryPhone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">{language === "sw" ? "Tuma ujumbe WhatsApp" : "Message on WhatsApp"}</a>}
        {settings?.contact_email && <a href={`mailto:${settings.contact_email}`}>{settings.contact_email}</a>}
      </article> : null}
      {secondaryName || secondaryPhone ? <article>
        <p className="visitor-eyebrow">{language === "sw" ? "OFISI YA KANISA" : "CHURCH OFFICE"}</p>
        {secondaryName && <h2>{secondaryName}</h2>}
        {secondaryPhone && <a href={`tel:${secondaryPhone}`}>{secondaryPhone}</a>}
        {secondaryPhone && <a className="button button-gold" href={`https://wa.me/${secondaryPhone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">WhatsApp</a>}
      </article> : null}
      {!hasContactDetails && <p role="status" className="visitor-contact-empty">{language === "sw" ? "Taarifa za mawasiliano hazipatikani kwa sasa." : "Church contact details are not currently available."}</p>}
    </section>
  </main>;
}
