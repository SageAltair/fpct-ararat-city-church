"use client";

import { useState } from "react";
import { ImagePlus, LoaderCircle } from "lucide-react";
import { useAdminLanguage } from "../AdminLanguage";

export default function FeaturedImageUpload({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const { t } = useAdminLanguage();
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState("");
  const [rightsHolder, setRightsHolder] = useState("");
  const [evidence, setEvidence] = useState("");
  const [scope, setScope] = useState("Permission for public online publication on the FPCT Ararat City Church website.");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function upload() {
    if (!file) { setMessage(t("Chagua picha kwanza.", "Choose an image first.")); return; }
    if (!file.type.startsWith("image/")) { setMessage(t("Chagua faili la picha.", "Select an image file.")); return; }
    if (!rightsHolder.trim() || evidence.trim().length < 3 || scope.trim().length < 10 || !confirmed) {
      setMessage(t("Kamilisha uthibitisho wa haki za picha kabla ya kupakia.", "Complete the image rights confirmation before uploading."));
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const form = new FormData();
      form.set("title", file.name.replace(/\.[^.]+$/, "").slice(0, 180) || "Article featured image");
      form.set("category", "general");
      form.set("description", "Featured image for a church publication.");
      form.set("alt", alt);
      form.set("file", file);
      form.set("public", "on");
      form.set("rightsBasis", "church_authored");
      form.set("rightsHolder", rightsHolder);
      form.set("rightsEvidenceReference", evidence);
      form.set("rightsDistributionScope", scope);
      form.set("rightsConfirmed", "on");
      const response = await fetch("/api/media", { method: "POST", body: form });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || typeof result.asset?.file_url !== "string") throw new Error(result.error || t("Picha haikupakiwa.", "Image upload failed."));
      onChange(result.asset.file_url);
      setMessage(t("Picha imepakiwa na kuunganishwa na chapisho.", "Image uploaded and attached to this publication."));
    } catch (error) {
      setMessage(error instanceof Error ? t(error.message) : t("Hitilafu ya mtandao.", "Network error."));
    } finally { setBusy(false); }
  }

  return <section className="md:col-span-2 rounded-xl border border-[var(--fpct-ministry-border)] bg-[var(--fpct-admin-workspace-page)] p-4">
    <div className="flex items-center gap-2 text-sm font-semibold"><ImagePlus size={17}/>{t("Picha kuu ya chapisho", "Featured article image")}</div>
    <p className="mt-1 text-xs text-[var(--fpct-admin-workspace-muted)]">{t("Pakia picha moja kwa moja. URL itaunganishwa yenyewe baada ya kupakia.", "Upload an image directly. Its URL is attached automatically after upload.")}</p>
    {value && <><div role="img" aria-label={t("Picha ya chapisho", "Featured image preview")} className="studio-article-cover mt-3" style={{backgroundImage:`url("${value}")`}}/><div className="mt-2 flex flex-wrap items-center justify-between gap-2"><p className="break-all text-xs text-[var(--fpct-admin-workspace-accent)]">{t("Picha imeunganishwa", "Image attached")}</p><button type="button" onClick={()=>onChange("")} className="text-xs underline">{t("Ondoa picha", "Remove image")}</button></div></>}
    <div className="mt-3 grid gap-3 md:grid-cols-2">
      <label className="studio-field"><span>{t("Chagua picha", "Choose image")}</span><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
      <label className="studio-field"><span>{t("Maandishi mbadala", "Alt text")}</span><input value={alt} onChange={e=>setAlt(e.target.value)} placeholder={t("Maelezo ya picha kwa wasomaji wa skrini", "Describe the image for screen readers")}/></label>
      <label className="studio-field"><span>{t("Mwandishi / mwenye haki", "Author / rights holder")}</span><input value={rightsHolder} onChange={e=>setRightsHolder(e.target.value)}/></label>
      <label className="studio-field"><span>{t("Rejea ya ushahidi wa haki", "Rights evidence reference")}</span><input value={evidence} onChange={e=>setEvidence(e.target.value)}/></label>
      <label className="studio-field md:col-span-2"><span>{t("Wigo wa ruhusa ya uchapishaji", "Publication permission scope")}</span><textarea rows={2} value={scope} onChange={e=>setScope(e.target.value)}/></label>
      <label className="studio-check md:col-span-2"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/><span>{t("Nimethibitisha kuwa kanisa lina haki ya kuchapisha picha hii hadharani mtandaoni.", "I confirm the church has the rights to publish this image publicly online.")}</span></label>
    </div>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><span className="text-[10px] text-[var(--fpct-admin-workspace-muted)]">JPG, PNG, WEBP, GIF · 25 MB max</span><button type="button" disabled={busy||!file} onClick={upload} className="studio-primary">{busy?<LoaderCircle size={15} className="animate-spin"/>:<ImagePlus size={15}/>}{busy?t("Inapakia…","Uploading…"):t("Pakia picha","Upload image")}</button></div>
    {message&&<p role="status" className="mt-2 text-xs text-[var(--fpct-admin-workspace-muted)]">{message}</p>}
  </section>;
}
