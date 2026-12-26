"use client";

import { useState } from "react";
import {useAdminLanguage} from "../AdminLanguage";

type Props = {
  event: {
    id: string;
    title: string;
    eventType: string;
    startsAt: string;
    endsAt: string | null;
    location: string | null;
    description: string | null;
    registrationRequired: boolean;
  };
};

export default function EventReportEditor({ event }: Props) {
  const {t}=useAdminLanguage();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(form: FormData) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/events/${event.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: event.title,
          eventType: event.eventType,
          startsAt: event.startsAt,
          endsAt: event.endsAt,
          location: event.location,
          registrationRequired: event.registrationRequired,
          description: form.get("description"),
          status: "completed",
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || t("Imeshindikana kuhifadhi taarifa ya tukio.","Could not save the event report."));
      setMessage(t("Taarifa ya tukio imehifadhiwa. Ukurasa unahuishwa...","Event report saved. Refreshing…"));
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? t(error.message) : t("Hitilafu ya mtandao. Jaribu tena.","Network error. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3">
      <button type="button" onClick={() => setOpen(!open)} className="text-xs font-semibold text-[var(--fpct-content-action-muted)] underline">
        {open ? t("Funga kihariri cha taarifa","Close report editor") : t("Ongeza / sasisha taarifa ya tukio","Add / update event report")}
      </button>
      {open && (
        <form action={submit} className="mt-3 grid gap-2">
          <textarea
            name="description"
            rows={5}
            defaultValue={event.description || ""}
            placeholder={t("Nini kilitokea? Shiriki mambo muhimu, mahudhurio, ushuhuda, matokeo na hatua zinazofuata.","What happened? Share highlights, attendance milestones, testimonies, outcomes and next steps.")}
            className="w-full border border-[var(--fpct-ministry-border)] p-3 text-sm"
          />
          <button disabled={busy} className="w-fit bg-[var(--fpct-admin-workspace-text)] px-4 py-2 text-xs text-white">
            {busy ? t("Inahifadhi...","Saving…") : t("Hifadhi taarifa ya tukio","Save event report")}
          </button>
        </form>
      )}
      {message && <p role="status" className="mt-2 text-xs text-[var(--fpct-content-action-muted)]">{message}</p>}
    </div>
  );
}
