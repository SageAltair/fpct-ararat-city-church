"use client";

import { useRef, useState } from "react";
import { FileUp, LoaderCircle } from "lucide-react";
import { useAdminLanguage } from "../AdminLanguage";

export default function MediaCreateForm() {
  const { t } = useAdminLanguage();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [ok, setOk] = useState(false);
  const [isPublic, setIsPublic] = useState(false);
  const [rightsBasis, setRightsBasis] = useState("church_authored");
  const input = useRef<HTMLInputElement>(null);

  async function submit(formData: FormData) {
    setBusy(true);
    setMessage("");
    setOk(false);
    try {
      const file = formData.get("file");
      if (!(file instanceof File) || !file.size) {
        throw new Error(t("Chagua faili la kupakia.", "Choose a file to upload."));
      }
      if (file.size > 25 * 1024 * 1024) {
        throw new Error(t("Faili limezidi ukubwa wa MB 25.", "The file exceeds the 25 MB limit."));
      }
      const response = await fetch("/api/media", { method: "POST", body: formData });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error || t("Faili halikupakiwa.", "The file could not be uploaded."));
      }
      setOk(true);
      setMessage(t("Faili limepakiwa. Orodha inasasishwa...", "Upload complete. Refreshing the studio..."));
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
        <span className="studio-form-icon"><FileUp size={19} /></span>
        <div>
          <p className="text-sm font-semibold text-[var(--fpct-admin-workspace-text)]">{t("Pakia rasilimali ya kanisa", "Upload a church resource")}</p>
          <p className="mt-1 text-xs leading-5 text-[var(--fpct-admin-workspace-muted)]">{t("Picha, sauti, video au PDF. Faili la umma litaonekana kwenye tovuti; faili la faragha litabaki kwa watumiaji wenye ruhusa.", "Images, audio, video or PDF. Public files appear on the website; private files remain restricted to authorized users.")}</p>
        </div>
      </div>

      <label className="studio-field">
        <span>{t("Jina la rasilimali", "Resource title")} *</span>
        <input required name="title" minLength={2} maxLength={180} placeholder={t("Mfano: Mahubiri ya Jumapili", "e.g. Sunday sermon")} />
      </label>
      <label className="studio-field">
        <span>{t("Aina ya rasilimali", "Category")}</span>
        <select name="category">
          <option value="general">{t("Jumla", "General")}</option>
          <option value="worship">{t("Ibada", "Worship")}</option>
          <option value="sermons">{t("Mahubiri", "Sermons")}</option>
          <option value="events">{t("Matukio", "Events")}</option>
          <option value="ministries">{t("Huduma", "Ministries")}</option>
          <option value="outreach">{t("Uinjilisti", "Outreach")}</option>
        </select>
      </label>
      <label className="studio-field md:col-span-2">
        <span>{t("Chagua faili", "Choose file")} *</span>
        <input ref={input} required name="file" type="file" accept="image/jpeg,image/png,image/webp,image/gif,audio/mpeg,audio/wav,audio/ogg,video/mp4,video/webm,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" />
      </label>
      <label className="studio-field md:col-span-2">
        <span>{t("Maelezo", "Description")}</span>
        <textarea name="description" rows={2} placeholder={t("Eleza rasilimali hii inahusu nini...", "Describe what this resource contains...")} />
      </label>
      <label className="studio-field">
        <span>{t("Maandishi mbadala ya picha", "Image alt text")}</span>
        <input name="alt" placeholder={t("Kwa picha pekee", "For images only")} />
      </label>

      <label className="studio-check self-end">
        <input type="checkbox" name="public" checked={isPublic} onChange={(event) => setIsPublic(event.target.checked)} />
        <span>{t("Chapisha kwenye tovuti ya umma", "Publish on the public website")}</span>
      </label>

      {isPublic && (
        <section className="md:col-span-2 border border-[var(--fpct-content-rights-border)] bg-[var(--fpct-content-rights-surface)] p-4">
          <h3 className="text-sm font-semibold text-[var(--fpct-admin-workspace-text)]">{t("Uthibitisho wa haki za uchapishaji", "Publication rights evidence")}</h3>
          <p className="mt-1 text-xs leading-5 text-[var(--fpct-admin-workspace-muted)]">{t("Weka chanzo cha haki na rejea ya ushahidi. Kuthibitisha pekee hakubadilishi ruhusa inayohitajika.", "Record the rights basis and evidence reference. A checkbox alone does not create permission.")}</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <label className="studio-field">
              <span>{t("Msingi wa haki", "Rights basis")} *</span>
              <select name="rightsBasis" value={rightsBasis} onChange={(event) => setRightsBasis(event.target.value)} required>
                <option value="church_authored">{t("Imeandikwa na kanisa", "Church-authored")}</option>
                <option value="public_domain">{t("Kazi ya umma (public domain)", "Public-domain work")}</option>
                <option value="written_permission">{t("Ruhusa ya maandishi", "Written permission")}</option>
              </select>
            </label>
            <label className="studio-field">
              <span>{t("Mwandishi au mwenye haki", "Author or rights holder")} *</span>
              <input name="rightsHolder" required minLength={2} maxLength={180} />
            </label>
            <label className="studio-field md:col-span-2">
              <span>{t("Rejea ya ushahidi wa haki", "Rights evidence reference")} *</span>
              <input name="rightsEvidenceReference" required minLength={3} maxLength={500} placeholder={t("Namba ya kumbukumbu, jina la hati au kiungo cha chanzo", "Record ID, document name or source URL")} />
            </label>
            {rightsBasis === "written_permission" && (
              <label className="studio-field">
                <span>{t("Tarehe ya ruhusa", "Permission date")} *</span>
                <input type="date" name="rightsPermissionDate" required max={new Date().toISOString().slice(0, 10)} />
              </label>
            )}
            <label className="studio-field md:col-span-2">
              <span>{t("Wigo wa ruhusa", "Distribution scope")} *</span>
              <textarea name="rightsDistributionScope" required minLength={10} maxLength={500} rows={2} placeholder={t("Eleza ruhusa ya usambazaji wa umma mtandaoni kwenye tovuti ya kanisa.", "Describe permission for public online distribution on the church website.")} />
            </label>
            <label className="studio-check md:col-span-2">
              <input type="checkbox" name="rightsConfirmed" required />
              <span>{t("Nimekagua ushahidi na kuthibitisha kuwa unaruhusu usambazaji wa umma mtandaoni.", "I reviewed the evidence and confirm it permits public online distribution.")}</span>
            </label>
          </div>
        </section>
      )}

      <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[10px] text-[var(--fpct-finance-muted-soft)]">{t("JPG, PNG, WEBP, GIF, MP3, WAV, OGG, MP4, WEBM, PDF, DOCX au TXT. Hadi MB 25.", "JPG, PNG, WEBP, GIF, MP3, WAV, OGG, MP4, WEBM, PDF, DOCX or TXT. Up to 25 MB.")}</p>
        <button disabled={busy} className="studio-primary">
          {busy ? <LoaderCircle className="animate-spin" size={15} /> : <FileUp size={15} />}
          {busy ? t("Inapakia...", "Uploading...") : t("Pakia rasilimali", "Upload resource")}
        </button>
      </div>
      {message && <p role="status" className={ok ? "studio-message success" : "studio-message error"}>{message}</p>}
    </form>
  );
}
