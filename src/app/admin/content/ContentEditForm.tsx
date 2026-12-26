"use client";

import { useState } from "react";
import FeaturedImageUpload from "./FeaturedImageUpload";
import ArticleRichTextEditor from "./ArticleRichTextEditor";
import {useAdminLanguage} from "../AdminLanguage";

type Item = {
  id: string;
  title: string;
  title_sw: string | null;
  preacher: string;
  scripture_reference: string | null;
  summary: string | null;
  content: string | null;
  audio_url: string | null;
  video_url: string | null;
  sermon_date: string | Date;
  language: string;
  content_type: string;
  status: string;
  featured_image_url?: string | null;
};

function dateInput(value: string | Date) {
  if (value instanceof Date) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return String(value).slice(0, 10);
}

export default function ContentEditForm({ item }: { item: Item }) {
  const {t}=useAdminLanguage();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [featuredImageUrl, setFeaturedImageUrl] = useState(item.featured_image_url || "");
  const [content, setContent] = useState(item.content || "");

  async function submit(form: FormData) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/sermons/${item.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: form.get("title"),
          titleSw: form.get("titleSw"),
          preacher: form.get("preacher"),
          scripture: form.get("scripture"),
          summary: form.get("summary"),
          content: form.get("content"),
          featuredImageUrl: featuredImageUrl || null,
          audioUrl: form.get("audio"),
          videoUrl: form.get("video"),
          sermonDate: form.get("date"),
          language: form.get("language"),
          contentType: form.get("contentType"),
          status: form.get("status"),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || t("Usasishaji wa chapisho haukufanikiwa.","Publication update failed."));
      setMessage(t("Chapisho limesasishwa. Ukurasa unahuishwa...","Publication updated. Refreshing…"));
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? t(error.message) : t("Hitilafu ya mtandao. Jaribu tena.","Network error. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 border-t border-[var(--fpct-ministry-border)] pt-3">
      <button type="button" onClick={() => setOpen(!open)} className="text-xs font-semibold text-[var(--fpct-content-action-muted)] underline">
        {open ? t("Funga kihariri","Close editor") : t("Hariri chapisho","Edit publication")}
      </button>
      {open && (
        <form action={submit} className="studio-edit-form mt-3 grid gap-2 md:grid-cols-2">
          <input name="title" required defaultValue={item.title} className="border p-2 text-sm" aria-label={t("Kichwa","Title")} />
          <input name="titleSw" defaultValue={item.title_sw || ""} className="border p-2 text-sm" aria-label={t("Kichwa kwa Kiswahili (hiari)","Swahili title (optional)")} placeholder={t("Kichwa kwa Kiswahili (hiari)","Swahili title (optional)")} />
          <select name="language" defaultValue={item.language === "en" ? "en" : "sw"} className="border p-2 text-sm" aria-label={t("Lugha","Language")}>
            <option value="sw">{t("Kiswahili","Swahili")}</option><option value="en">{t("Kiingereza","English")}</option>
          </select>
          <select name="contentType" defaultValue={item.content_type || "sermon"} className="border p-2 text-sm" aria-label={t("Aina ya chapisho","Publication type")}>
            <option value="sermon">{t("Mahubiri","Sermon")}</option><option value="teaching">{t("Fundisho la Biblia","Bible teaching")}</option><option value="article">{t("Makala","Article")}</option><option value="devotional">{t("Tafakari","Devotional")}</option>
          </select>
          <input name="preacher" defaultValue={item.preacher} className="border p-2 text-sm" aria-label={t("Mwandishi au mhubiri","Author or preacher")} />
          <input name="scripture" defaultValue={item.scripture_reference || ""} placeholder={t("Andiko la Biblia","Scripture")} className="border p-2 text-sm" />
          <input name="date" type="date" required defaultValue={dateInput(item.sermon_date)} className="border p-2 text-sm" />
          <select name="status" defaultValue={item.status} className="border p-2 text-sm" aria-label={t("Hali","Status")}>
            <option value="published">{t("Imechapishwa","Published")}</option><option value="draft">{t("Rasimu","Draft")}</option><option value="archived">{t("Imewekwa kwenye kumbukumbu","Archived")}</option>
          </select>
          <textarea name="summary" rows={2} defaultValue={item.summary || ""} placeholder={t("Muhtasari kwa lugha iliyochaguliwa","Summary in selected language")} className="border p-2 text-sm md:col-span-2" />
          <input type="hidden" name="content" value={content} />
          <ArticleRichTextEditor value={content} onChange={setContent} />
          <input type="hidden" name="featuredImageUrl" value={featuredImageUrl} />
          <FeaturedImageUpload value={featuredImageUrl} onChange={setFeaturedImageUrl} />
          <input name="audio" type="url" defaultValue={item.audio_url || ""} placeholder={t("Kiungo cha sauti","Audio URL")} className="border p-2 text-sm" />
          <input name="video" type="url" defaultValue={item.video_url || ""} placeholder={t("Kiungo cha video","Video URL")} className="border p-2 text-sm" />
          <button disabled={busy} className="w-fit bg-[var(--fpct-admin-workspace-text)] px-4 py-2 text-xs text-white md:col-span-2">
            {busy ? t("Inahifadhi...","Saving…") : t("Hifadhi mabadiliko","Save changes")}
          </button>
        </form>
      )}
      {message && <p role="status" className="mt-2 text-xs text-[var(--fpct-content-action-muted)]">{message}</p>}
    </div>
  );
}
