import { NextResponse } from "next/server";
import { listSermons } from "@/modules/sermons/infrastructure/repository";

export const runtime = "nodejs";

export async function GET() {
  const sermons = await listSermons(true);
  return NextResponse.json({
    sermons: sermons.map(s => ({
      id: s.id, sermon_number: s.sermon_number, title: s.title, title_sw: s.title_sw,
      preacher: s.preacher, scripture_reference: s.scripture_reference, summary: s.summary,
      content: s.content, content_type: s.content_type || "sermon", audio_url: s.audio_url,
      video_url: s.video_url, featured_image_url: s.featured_image_url,
      sermon_date: s.sermon_date, language: s.language, published_at: s.published_at,
    })),
  });
}
