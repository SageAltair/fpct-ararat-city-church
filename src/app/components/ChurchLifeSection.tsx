"use client";

import Image from "next/image";
import Link from "next/link";
import { publicationTypeLabel } from "../publication-taxonomy";

type Language = "en" | "sw";
type PublicPublication = {
  id: string;
  title: string;
  title_sw: string | null;
  preacher: string;
  scripture_reference: string | null;
  summary: string | null;
  content_type?: string;
  featured_image_url?: string | null;
  sermon_date: string;
  language: string;
};

export default function ChurchLifeSection({ sermons, language }: { sermons: PublicPublication[]; language: Language }) {
  const publications = sermons.filter(item => item.language === language);
  const dateLabel = (value: string) => new Date(value).toLocaleDateString(language === "sw" ? "sw-TZ" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  return <section className="section-wrap py-16" aria-labelledby="legacy-publication-list-title">
    <div className="mb-8">
      <p className="public-resource-eyebrow">{language === "sw" ? "RASILIMALI ZA KANISA" : "CHURCH RESOURCES"}</p>
      <h2 id="legacy-publication-list-title" className="font-serif text-4xl">{language === "sw" ? "Makala na mafundisho" : "Articles and teaching"}</h2>
      <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--fpct-public-muted)]">{language === "sw" ? "Machapisho ya kanisa kwa ajili ya kujifunza na kukua katika imani." : "Church publications for learning and growing in faith."}</p>
    </div>
    {publications.length ? <div className="public-library-grid">{publications.map(item => <Link key={item.id} href={"/" + language + "/publications/" + encodeURIComponent(item.id)} className="public-library-card">
      <div className="public-library-card-image">{item.featured_image_url ? <Image src={item.featured_image_url} alt="" fill unoptimized sizes="(max-width: 680px) 100vw, 33vw" /> : <span>{publicationTypeLabel(item.content_type, language)}</span>}</div>
      <div className="public-library-card-copy">
        <p>{publicationTypeLabel(item.content_type, language)} · {dateLabel(item.sermon_date)}</p>
        <h5>{language === "sw" ? item.title_sw || item.title : item.title}</h5>
        <span className="public-library-byline">{item.preacher}{item.scripture_reference ? " · " + item.scripture_reference : ""}</span>
        {item.summary && <p className="public-library-summary">{item.summary}</p>}
        <b>{language === "sw" ? "SOMA" : "READ"}</b>
      </div>
    </Link>)}</div> : <p className="public-resource-state">{language === "sw" ? "Machapisho yaliyoidhinishwa yataonekana hapa." : "Approved publications will appear here when available."}</p>}
  </section>;
}
