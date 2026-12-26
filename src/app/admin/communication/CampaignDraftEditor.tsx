"use client";

import { useEffect, useRef, useState } from "react";
import { useAdminLanguage } from "../AdminLanguage";

export default function CampaignDraftEditor({ campaign }: { campaign: { id: string; title: string; subject: string; body: string } }) {
  const { t } = useAdminLanguage();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(campaign.title);
  const [subject, setSubject] = useState(campaign.subject);
  const [body, setBody] = useState(campaign.body);
  const [preview, setPreview] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    const trigger = triggerRef.current;
    const first = dialog?.querySelector<HTMLElement>("input, textarea, button");
    first?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") { setOpen(false); return; }
      if (event.key !== "Tab" || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'));
      if (!focusable.length) return;
      const firstItem = focusable[0];
      const lastItem = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === firstItem) { event.preventDefault(); lastItem.focus(); }
      else if (!event.shiftKey && document.activeElement === lastItem) { event.preventDefault(); firstItem.focus(); }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("keydown", onKeyDown); trigger?.focus(); };
  }, [open]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/email-campaigns/" + campaign.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, subject, body }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t("Imeshindikana kuhifadhi rasimu.", "Could not save draft."));
      window.location.reload();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t("Imeshindikana kuhifadhi rasimu.", "Could not save draft."));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button ref={triggerRef} type="button" onClick={() => setOpen(true)} className="border border-[var(--fpct-admin-settings-control-border)] px-3 py-2 text-xs text-[var(--fpct-admin-workspace-text)]">{t("Hariri", "Edit")}</button>
    {open && <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="campaign-edit-title" aria-describedby="campaign-edit-description" className="w-full max-w-xl bg-white p-6 shadow-xl">
        <h2 id="campaign-edit-title" className="font-serif text-2xl">{t("Hariri rasimu ya kampeni", "Edit campaign draft")}</h2>
        <p id="campaign-edit-description" className="mt-2 text-sm text-[var(--fpct-ministry-copy)]">{t("Ingiza upya ujumbe wa kampeni kabla haijatumwa.", "Enter the campaign message again before it is sent.")}</p>
        <form onSubmit={save} className="mt-4 space-y-3">
          <label className="block text-sm">{t("Jina la kampeni", "Campaign name")}<input required minLength={3} maxLength={180} value={title} onChange={event => setTitle(event.target.value)} className="mt-1 w-full border border-[var(--fpct-admin-settings-control-border)] p-3" /></label>
          <label className="block text-sm">{t("Mada", "Subject")}<input required minLength={3} maxLength={200} value={subject} onChange={event => setSubject(event.target.value)} className="mt-1 w-full border border-[var(--fpct-admin-settings-control-border)] p-3" /></label>
          <label className="block text-sm">{t("Ujumbe", "Message")}<textarea required minLength={5} maxLength={20000} value={body} onChange={event => setBody(event.target.value)} rows={8} className="mt-1 w-full border border-[var(--fpct-admin-settings-control-border)] p-3" /></label>
          <button type="button" aria-expanded={preview} onClick={() => setPreview(value => !value)} className="border border-[var(--fpct-admin-settings-control-border)] px-3 py-2 text-sm">{preview ? t("Ficha mwonekano", "Hide preview") : t("Hakiki ujumbe", "Preview message")}</button>
          {preview && <article aria-label={t("Hakiki barua pepe", "Email preview")} className="border border-[var(--fpct-admin-settings-control-border)] bg-[var(--fpct-admin-automation-idle-surface)] p-4"><p className="text-xs text-[var(--fpct-communication-muted)]">FPCT ARARAT CITY CHURCH · SINGIDA</p><h3 className="mt-3 font-serif text-xl">{title}</h3><p className="mt-2 text-sm font-semibold">{subject}</p><p className="mt-3 whitespace-pre-wrap text-sm leading-6">{body}</p></article>}
          {notice && <p role="alert" className="text-sm text-red-700">{notice}</p>}
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setOpen(false)} className="border border-[var(--fpct-admin-settings-control-border)] px-4 py-2 text-sm">{t("Funga", "Close")}</button><button disabled={busy} className="bg-[var(--fpct-admin-workspace-action)] px-4 py-2 text-sm text-white disabled:opacity-50">{busy ? t("Inahifadhi...", "Saving...") : t("Hifadhi", "Save")}</button></div>
        </form>
      </section>
    </div>}
  </>;
}
