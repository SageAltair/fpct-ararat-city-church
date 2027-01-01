"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import RichArticleBody from "./RichArticleBody";
import { publicationTypeLabel } from "../publication-taxonomy";

type Language = "en" | "sw";
export type Publication = {
  id: string; title: string; title_sw: string | null; preacher: string;
  scripture_reference: string | null; summary: string | null; content: string | null;
  content_type: string; audio_url: string | null; video_url: string | null;
  featured_image_url: string | null; sermon_date: string; language: string;
};
type Props = { id: string; language: Language; initialPublications?: Publication[] };
const dateLabel = (value: string, language: Language) => new Date(value).toLocaleDateString(language === "sw" ? "sw-TZ" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
const typeLabel = (type: string, sw: boolean) => publicationTypeLabel(type, sw ? "sw" : "en");

export default function PublicPublicationPage({ id, language, initialPublications }: Props) {
  const [publications, setPublications] = useState<Publication[]>(initialPublications ?? []);
  const [loading, setLoading] = useState(!initialPublications);
  const [failed, setFailed] = useState(false);
  const sw = language === "sw";
  const localized = (path: string) => `/${language}${path}`;
  useEffect(() => {
    if (initialPublications) return;
    let active = true;
    fetch("/api/public/sermons", { cache: "no-store" }).then(async response => {
      if (!response.ok) throw new Error("Publications unavailable");
      return response.json();
    }).then(data => { if (active) setPublications(Array.isArray(data.sermons) ? data.sermons : []); })
      .catch(() => { if (active) setFailed(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [initialPublications]);
  const publication = publications.find(item => item.id === id && item.language === language);
  const related = useMemo(() => publications.filter(item => item.language === language && item.id !== id)
    .sort((a, b) => Number(b.content_type === publication?.content_type) - Number(a.content_type === publication?.content_type) || String(b.sermon_date).localeCompare(String(a.sermon_date)))
    .slice(0, 3), [publications, id, language, publication?.content_type]);

  if (loading) return <main className="publication-state"><p>{sw ? "Inafungua chapisho..." : "Opening publication..."}</p></main>;
  if (failed || !publication) return <main className="publication-state"><div><p className="publication-eyebrow">{failed ? (sw ? "TATIZO LA MUUNGANISHO" : "CONNECTION ISSUE") : (sw ? "CHAPISHO HALIPATIKANI" : "PUBLICATION NOT FOUND")}</p><h1>{failed ? (sw ? "Imeshindikana kufungua chapisho." : "We could not load this publication.") : (sw ? "Chapisho hili halipatikani." : "This publication is no longer available.")}</h1><Link className="publication-back-link" href={localized("/resources")}>{sw ? "Rudi kwenye maktaba" : "Back to the library"}</Link></div></main>;

  const title = sw ? publication.title_sw || publication.title : publication.title;
  const publicationType = typeLabel(publication.content_type, sw);
  const backHref = localized("/resources");
  return <main className="publication-page">
    <div className="publication-topline"><Link href={backHref}>{sw ? "← Maktaba ya kanisa" : "← Church library"}</Link><span>{publicationType}</span></div>
    <article className="publication-article">
      <header className="publication-header">
        <p className="publication-eyebrow">{publicationType} <span>·</span> {dateLabel(publication.sermon_date, language)}</p>
        <h1>{title}</h1>
        {publication.summary && <p className="publication-deck">{publication.summary}</p>}
        <div className="publication-byline"><span>{sw ? "Imeandaliwa na" : "By"} <strong>{publication.preacher}</strong></span>{publication.scripture_reference && <span>{publication.scripture_reference}</span>}</div>
      </header>
      {publication.featured_image_url && <figure className="publication-featured-figure"><Image src={publication.featured_image_url} alt={title} fill priority unoptimized sizes="(max-width: 760px) 100vw, 1160px" className="publication-featured-photo" /><figcaption>{title}</figcaption></figure>}
      <div className="publication-reading-layout">
        <div className="publication-reading-content">
          {publication.content ? <RichArticleBody html={publication.content} className="article-body-public publication-prose" /> : <p className="publication-empty-copy">{sw ? "Maudhui ya chapisho hili hayajaongezwa bado." : "The full text for this publication has not been added yet."}</p>}
          {(publication.audio_url || publication.video_url) && <div className="publication-media-links">{publication.audio_url && <a href={publication.audio_url} target="_blank" rel="noreferrer">{sw ? "Sikiliza chapisho" : "Listen to this publication"}</a>}{publication.video_url && <a href={publication.video_url} target="_blank" rel="noreferrer">{sw ? "Tazama video" : "Watch the video"}</a>}</div>}
        </div>
        <aside className="publication-reading-aside"><p>{sw ? "ENDELEA KUKUA" : "KEEP GROWING"}</p><span>{sw ? "Soma kwa utulivu. Tafakari. Tumia unachojifunza." : "Take your time. Reflect. Put what you learn into practice."}</span><Link href={backHref}>{sw ? "Gundua maktaba" : "Explore the library"}</Link></aside>
      </div>
    </article>
    <section className="publication-related" aria-labelledby="publication-related-title">
      <div className="publication-related-heading"><div><p className="publication-eyebrow">{sw ? "HATUA INAYOFUATA" : "THE NEXT READ"}</p><h2 id="publication-related-title">{sw ? "Endelea kusoma" : "Continue reading"}</h2></div><Link href={backHref}>{sw ? "Maktaba yote" : "View all publications"}</Link></div>
      {related.length ? <div className="publication-related-grid">{related.map(item => <Link className="publication-related-card" href={localized(`/publications/${encodeURIComponent(item.id)}`)} key={item.id}>
        <div className="publication-related-image">{item.featured_image_url ? <Image src={item.featured_image_url} alt="" fill unoptimized sizes="(max-width: 600px) 100vw, 33vw" /> : <span>{typeLabel(item.content_type, sw)}</span>}</div>
        <div className="publication-related-copy"><span>{typeLabel(item.content_type, sw)} · {dateLabel(item.sermon_date, language)}</span><h3>{sw ? item.title_sw || item.title : item.title}</h3>{item.summary && <p>{item.summary}</p>}<b>{sw ? "SOMA MAKALA" : "READ PUBLICATION"} <span aria-hidden="true">↗</span></b></div>
      </Link>)}</div> : <p className="publication-related-empty">{sw ? "Hakuna machapisho mengine kwa sasa." : "There are no other publications to recommend yet."}</p>}
    </section>
  </main>;
}
