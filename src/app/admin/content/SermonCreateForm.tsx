"use client";

import { useState } from "react";
import FeaturedImageUpload from "./FeaturedImageUpload";
import ArticleRichTextEditor from "./ArticleRichTextEditor";
import { BookOpenText, LoaderCircle, Send } from "lucide-react";
import { useAdminLanguage } from "../AdminLanguage";

function todayLocal() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function SermonCreateForm() {
  const { t } = useAdminLanguage();
  const [date, setDate] = useState(todayLocal);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [featuredImageUrl, setFeaturedImageUrl] = useState("");
  const [content, setContent] = useState("");

  async function submit(form: FormData) {
    setBusy(true);
    setMessage("");
    setSuccess(false);
    try {
      const response = await fetch("/api/sermons", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: form.get("title"),
          preacher: form.get("preacher"),
          scripture: form.get("scripture"),
          summary: form.get("summary"),
          content: form.get("content"),
          featuredImageUrl: featuredImageUrl || null,
          audioUrl: form.get("audio") || null,
          videoUrl: form.get("video") || null,
          sermonDate: form.get("date"),
          language: form.get("language"),
          contentType: form.get("contentType"),
          status: form.get("status"),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || t("Chapisho halijahifadhiwa.", "The publication could not be saved."));
      setSuccess(true);
      setMessage(t("Chapisho limehifadhiwa. Orodha inasasishwa...", "Publication saved. Refreshing the studio..."));
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? t(error.message) : t("Hitilafu ya mtandao. Jaribu tena.", "Network error. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form action={submit} className="studio-form grid gap-4 rounded-xl border border-[var(--fpct-ministry-border)] bg-white p-5 md:grid-cols-2">
      <div className="md:col-span-2 flex items-start gap-3">
        <span className="studio-form-icon"><BookOpenText size={19} /></span>
        <div>
          <p className="text-sm font-semibold text-[var(--fpct-admin-workspace-text)]">{t("Andaa chapisho jipya", "Create a publication")}</p>
          <p className="mt-1 text-xs leading-5 text-[var(--fpct-admin-workspace-muted)]">{t("Chagua lugha ya chapisho. Kwa tafsiri, tengeneza chapisho tofauti kwa lugha nyingine.", "Choose the publication language. Create a separate publication for its translation.")}</p>
        </div>
      </div>
      <label className="studio-field md:col-span-2">
        <span>{t("Kichwa cha chapisho", "Publication title")} *</span>
        <input required name="title" placeholder={t("Andika kichwa kinachoeleweka", "Write a clear title")} />
      </label>
      <label className="studio-field">
        <span>{t("Lugha", "Language")}</span>
        <select name="language" defaultValue="sw"><option value="sw">{t("Kiswahili","Swahili")}</option><option value="en">{t("Kiingereza","English")}</option></select>
      </label>
      <label className="studio-field">
        <span>{t("Aina ya chapisho", "Publication type")}</span>
        <select name="contentType" defaultValue="teaching">
          <option value="article">{t("Makala", "Article")}</option>
          <option value="teaching">{t("Fundisho la Biblia", "Bible teaching")}</option>
          <option value="devotional">{t("Tafakari ya kila siku", "Devotional")}</option>
          <option value="sermon">{t("Mahubiri", "Sermon")}</option>
        </select>
      </label>
      <label className="studio-field">
        <span>{t("Mwandishi / mhubiri", "Author / preacher")}</span>
        <input name="preacher" placeholder={t("Jina au FPCT Ararat City Church", "Name or FPCT Ararat City Church")} />
      </label>
      <label className="studio-field">
        <span>{t("Andiko la Biblia", "Scripture reference")}</span>
        <input name="scripture" placeholder="Mathayo 28:19–20" />
      </label>
      <label className="studio-field">
        <span>{t("Tarehe ya chapisho", "Publication date")} *</span>
        <input required type="date" name="date" value={date} onChange={(event) => setDate(event.target.value)} />
      </label>
      <label className="studio-field">
        <span>{t("Hali ya chapisho", "Publication status")}</span>
        <select name="status">
          <option value="published">{t("Chapisha sasa", "Publish now")}</option>
          <option value="draft">{t("Hifadhi kama rasimu", "Save as draft")}</option>
        </select>
      </label>
      <label className="studio-field md:col-span-2">
        <span>{t("Muhtasari mfupi", "Short summary")}</span>
        <textarea name="summary" rows={2} placeholder={t("Utangulizi mfupi kwa lugha uliyochagua...", "A short introduction in the selected language...")} />
      </label>
      <input type="hidden" name="content" value={content} />
      <ArticleRichTextEditor value={content} onChange={setContent} />
      <input type="hidden" name="featuredImageUrl" value={featuredImageUrl} />
      <FeaturedImageUpload value={featuredImageUrl} onChange={setFeaturedImageUrl} />
      <label className="studio-field">
        <span>{t("Kiungo cha sauti (hiari)", "Audio URL (optional)")}</span>
        <input name="audio" type="url" placeholder="https://..." />
      </label>
      <label className="studio-field">
        <span>{t("Kiungo cha video (hiari)", "Video URL (optional)")}</span>
        <input name="video" type="url" placeholder="https://..." />
      </label>
      <div className="md:col-span-2 flex items-center justify-end">
        <button disabled={busy} className="studio-primary">
          {busy ? <LoaderCircle className="animate-spin" size={15} /> : <Send size={15} />}
          {busy ? t("Inahifadhi...", "Saving...") : t("Hifadhi chapisho", "Save publication")}
        </button>
      </div>
      {message && <p role="status" className={success ? "studio-message success" : "studio-message error"}>{message}</p>}
    </form>
  );
}
