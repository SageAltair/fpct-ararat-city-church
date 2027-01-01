"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { publicationTypeFilter, publicationTypeLabel } from "../publication-taxonomy";

type Language = "sw" | "en";
type MediaType = "image" | "audio" | "video" | "document";
type PublicMedia = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  media_type: MediaType;
  file_url: string;
  mime_type: string | null;
  alt_text: string | null;
};
type PublicPublication = {
  id: string;
  title: string;
  title_sw: string | null;
  summary: string | null;
  content_type: string;
  language: string;
  preacher: string;
  scripture_reference: string | null;
  sermon_date: string;
  featured_image_url: string | null;
  audio_url: string | null;
  video_url: string | null;
};
type ResourceFilter = "all" | "articles" | "devotionals" | "teachings" | "sermons" | "audio" | "video" | "documents" | "images";

const FILTERS: ResourceFilter[] = ["all", "articles", "devotionals", "teachings", "sermons", "audio", "video", "documents", "images"];
const FILTER_LABELS: Record<ResourceFilter, { en: string; sw: string }> = {
  all: { en: "All resources", sw: "Rasilimali zote" },
  articles: { en: "Articles", sw: "Makala" },
  devotionals: { en: "Devotionals", sw: "Tafakari" },
  teachings: { en: "Bible teachings", sw: "Mafundisho ya Biblia" },
  sermons: { en: "Sermons", sw: "Mahubiri" },
  audio: { en: "Audio", sw: "Sauti" },
  video: { en: "Video", sw: "Video" },
  documents: { en: "Documents", sw: "Nyaraka" },
  images: { en: "Images", sw: "Picha" },
};
const MEDIA_LABELS: Record<MediaType, { en: string; sw: string }> = {
  image: { en: "Image", sw: "Picha" },
  audio: { en: "Audio", sw: "Sauti" },
  video: { en: "Video", sw: "Video" },
  document: { en: "Document", sw: "Nyaraka" },
};
const dateLabel = (value: string, language: Language) =>
  new Date(value).toLocaleDateString(language === "sw" ? "sw-TZ" : "en-GB", { day: "numeric", month: "long", year: "numeric" });

export default function PublicMediaLibrary({ language }: { language: Language }) {
  const [items, setItems] = useState<PublicMedia[]>([]);
  const [publications, setPublications] = useState<PublicPublication[]>([]);
  const [filter, setFilter] = useState<ResourceFilter>("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [mediaFailed, setMediaFailed] = useState(false);
  const sw = language === "sw";
  const localized = (path: string) => `/${language}${path}`;

  useEffect(() => {
    let active = true;
    fetch("/api/public/sermons", { cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("Publication library unavailable");
        return response.json();
      })
      .then(data => { if (active) setPublications(Array.isArray(data.sermons) ? data.sermons : []); })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });

    fetch("/api/public/media", { cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("Media library unavailable");
        return response.json();
      })
      .then(data => { if (active) setItems(Array.isArray(data.media) ? data.media : []); })
      .catch(() => { if (active) setMediaFailed(true); });

    return () => { active = false; };
  }, []);

  const visiblePublications = useMemo(() => publications
    .filter(item => item.language === language)
    .filter(item => filter === "all" || ["articles", "devotionals", "teachings", "sermons"].includes(filter) && publicationTypeFilter(item.content_type) === filter)
    .filter(item => {
      const needle = query.trim().toLocaleLowerCase();
      return !needle || [item.title, item.title_sw, item.summary, item.preacher, item.scripture_reference]
        .some(value => value?.toLocaleLowerCase().includes(needle));
    })
    .sort((a, b) => String(b.sermon_date).localeCompare(String(a.sermon_date))), [publications, language, filter, query]);

  const visibleMedia = useMemo(() => items
    .filter(item => filter === "all" || filter === "audio" && item.media_type === "audio" || filter === "video" && item.media_type === "video" || filter === "documents" && item.media_type === "document" || filter === "images" && item.media_type === "image")
    .filter(item => {
      const needle = query.trim().toLocaleLowerCase();
      return !needle || [item.title, item.description, item.category].some(value => value?.toLocaleLowerCase().includes(needle));
    }), [items, filter, query]);

  const resourceCount = visiblePublications.length + visibleMedia.length;
  const filterLabel = (value: ResourceFilter) => FILTER_LABELS[value][language];

  return <section className="public-resource-library section-wrap" aria-labelledby="resource-library-title">
    <div className="public-resource-heading">
      <div>
        <p className="public-resource-eyebrow">{sw ? "JIFUNZE · TAFAKARI · KUA" : "LEARN · REFLECT · GROW"}</p>
        <h2 id="resource-library-title">{sw ? "Maktaba ya rasilimali" : "Explore the resource library"}</h2>
        <p>{sw ? "Makala, tafakari, mafundisho ya Biblia na nyenzo za kusikiliza, kutazama na kusoma." : "Articles, devotionals, Bible teaching, and media to read, listen to, and watch."}</p>
      </div>
      <span className="public-resource-count">{resourceCount} {sw ? "rasilimali" : "resources"}</span>
    </div>

    <div className="public-resource-controls">
      <div className="public-resource-filters" role="group" aria-label={sw ? "Chuja rasilimali kwa aina" : "Filter resources by type"}>
        {FILTERS.map(value => <button key={value} type="button" aria-pressed={filter === value} className={filter === value ? "is-active" : ""} onClick={() => setFilter(value)}>{filterLabel(value)}</button>)}
      </div>
      <label className="public-resource-search">
        <span>{sw ? "Tafuta rasilimali" : "Search resources"}</span>
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={sw ? "Tafuta kwa kichwa au maudhui..." : "Search titles or descriptions..."} />
      </label>
    </div>

    {loading && <p className="public-resource-state" role="status">{sw ? "Inapakia rasilimali..." : "Loading resources..."}</p>}
    {failed && resourceCount === 0 && !loading && <p className="public-resource-state is-error" role="alert">{sw ? "Maktaba haikuweza kupakiwa. Tafadhali jaribu tena baadaye." : "The library could not be loaded. Please try again later."}</p>}

    {resourceCount > 0 && <div className="public-resource-grid">
      {visiblePublications.map(item => {
        const title = sw ? item.title_sw || item.title : item.title;
        return <Link key={`publication-${item.id}`} href={localized(`/publications/${encodeURIComponent(item.id)}`)} className="public-resource-card">
          <div className="public-resource-image">
            {item.featured_image_url
              ? <Image src={item.featured_image_url} alt="" fill unoptimized sizes="(max-width: 680px) 100vw, (max-width: 1000px) 50vw, 33vw" />
              : <span>{publicationTypeLabel(item.content_type, language)}</span>}
          </div>
          <div className="public-resource-card-copy">
            <p className="public-resource-meta">{publicationTypeLabel(item.content_type, language)} <span>·</span> {dateLabel(item.sermon_date, language)}</p>
            <h3>{title}</h3>
            <p className="public-resource-byline">{item.preacher}{item.scripture_reference ? ` · ${item.scripture_reference}` : ""}</p>
            {item.summary && <p className="public-resource-summary">{item.summary}</p>}
            <b>{sw ? "SOMA CHAPISHO" : "READ PUBLICATION"}</b>
          </div>
        </Link>;
      })}
      {visibleMedia.map(item => <article key={`media-${item.id}`} className="public-resource-card public-resource-media-card">
        {item.media_type === "image" && <a className="public-resource-image" href={item.file_url} target="_blank" rel="noreferrer" aria-label={sw ? `Fungua picha: ${item.title}` : `Open image: ${item.title}`}>
          <Image src={item.file_url} alt={item.alt_text || item.title} fill unoptimized sizes="(max-width: 680px) 100vw, (max-width: 1000px) 50vw, 33vw" />
        </a>}
        {item.media_type !== "image" && <div className="public-resource-image public-resource-media-cover"><span>{MEDIA_LABELS[item.media_type][language]}</span></div>}
        <div className="public-resource-card-copy">
          <p className="public-resource-meta">{MEDIA_LABELS[item.media_type][language]}</p>
          <h3>{item.title}</h3>
          {item.description && <p className="public-resource-summary">{item.description}</p>}
          {item.media_type === "audio" && <audio className="public-resource-player" controls preload="none" src={item.file_url}>{sw ? "Kivinjari hiki hakiwezi kucheza sauti." : "Your browser cannot play this audio."}</audio>}
          {item.media_type === "video" && <video className="public-resource-player" controls preload="none" src={item.file_url}>{sw ? "Kivinjari hiki hakiwezi kucheza video." : "Your browser cannot play this video."}</video>}
          {(item.media_type === "document" || item.media_type === "image") && <a className="public-resource-open" href={item.file_url} target="_blank" rel="noreferrer">{item.media_type === "image" ? (sw ? "Tazama picha" : "View image") : (sw ? "Fungua nyaraka" : "Open document")}</a>}
        </div>
      </article>)}
    </div>}

    {mediaFailed && resourceCount > 0 && <p className="public-resource-state is-error" role="status">{sw ? "Baadhi ya faili za midia hazikupatikana." : "Some media files could not be loaded."}</p>}
    {!loading && !failed && resourceCount === 0 && <p className="public-resource-state">{query.trim() || filter !== "all" ? (sw ? "Hakuna rasilimali zinazolingana na utafutaji huu." : "No resources match this search.") : (sw ? "Rasilimali zilizoidhinishwa zitachapishwa hapa." : "Approved church resources will appear here when published.")}</p>}
  </section>;
}
