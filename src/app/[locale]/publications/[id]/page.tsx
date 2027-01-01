import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listSermons } from "@/modules/sermons/infrastructure/repository";
import PublicPublicationPage, { type Publication } from "../../../components/PublicPublicationPage";

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  if (locale !== "sw" && locale !== "en") return { title: "Publication" };
  try {
    const publications = await listSermons(true);
    const publication = publications.find(item => String(item.id) === id && item.language === locale);
    if (!publication) return { title: locale === "sw" ? "Chapisho" : "Publication" };
    const title = locale === "sw" ? publication.title_sw || publication.title : publication.title;
    return {
      title,
      description: publication.summary || undefined,
      openGraph: {
        title,
        description: publication.summary || undefined,
        type: "article",
        publishedTime: publication.published_at && Number.isFinite(new Date(publication.published_at).getTime()) ? new Date(publication.published_at).toISOString() : undefined,
        images: publication.featured_image_url ? [publication.featured_image_url] : undefined,
      },
    };
  } catch {
    return { title: locale === "sw" ? "Chapisho" : "Publication" };
  }
}

export default async function PublicationRoute({ params }: Props) {
  const { locale, id } = await params;
  if (locale !== "sw" && locale !== "en") notFound();
  const rows = await listSermons(true);
  const current = rows.find(item => String(item.id) === id && item.language === locale);
  if (!current) notFound();
  const initialPublications: Publication[] = rows.map(item => ({
    id: String(item.id),
    title: String(item.title),
    title_sw: item.title_sw ? String(item.title_sw) : null,
    preacher: String(item.preacher || ""),
    scripture_reference: item.scripture_reference ? String(item.scripture_reference) : null,
    summary: item.summary ? String(item.summary) : null,
    content: item.content ? String(item.content) : null,
    content_type: String(item.content_type || "sermon"),
    audio_url: item.audio_url ? String(item.audio_url) : null,
    video_url: item.video_url ? String(item.video_url) : null,
    featured_image_url: item.featured_image_url ? String(item.featured_image_url) : null,
    sermon_date: String(item.sermon_date),
    language: String(item.language),
  }));
  return <PublicPublicationPage id={id} language={locale} initialPublications={initialPublications} />;
}
