"use client";

import { useState } from "react";

export type NotificationPreferenceValues = {
  announcements_enabled: boolean;
  ministry_updates_enabled: boolean;
  events_enabled: boolean;
  church_updates_enabled: boolean;
};

export default function NotificationPreferences({
  initial,
  english,
}: {
  initial: NotificationPreferenceValues;
  english: boolean;
}) {
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);

  const rows = [
    {
      key: "announcements_enabled" as const,
      title: english ? "Church announcements" : "Matangazo ya kanisa",
      description: english ? "Official church-wide and targeted announcements." : "Matangazo rasmi ya kanisa na yale ya huduma maalum.",
    },
    {
      key: "ministry_updates_enabled" as const,
      title: english ? "Ministry updates" : "Taarifa za huduma",
      description: english ? "Updates from ministries you actively belong to." : "Taarifa kutoka huduma ulizopangiwa.",
    },
    {
      key: "events_enabled" as const,
      title: english ? "Events and activities" : "Matukio na shughuli",
      description: english ? "Church events, schedules and activity updates." : "Matukio ya kanisa, ratiba na taarifa za shughuli.",
    },
    {
      key: "church_updates_enabled" as const,
      title: english ? "General church updates" : "Taarifa za jumla za kanisa",
      description: english ? "Non-personal news and general church information." : "Habari zisizo za binafsi na taarifa za jumla za kanisa.",
    },
  ];

  async function save() {
    setBusy(true);
    setMessage("");
    setMessageError(false);
    try {
      const response = await fetch("/api/member/notification-preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Save failed");
      setValues(result.preferences);
      setMessage(english ? "Notification preferences saved." : "Mipangilio ya arifa imehifadhiwa.");
    } catch {
      setMessageError(true);
      setMessage(english ? "Could not save preferences. Try again." : "Imeshindikana kuhifadhi mipangilio. Jaribu tena.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-10 border border-[#e1e3dc] bg-white p-5 sm:p-6">
      <div className="border-b border-[#edf0ea] pb-4">
        <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#a18450]">{english ? "YOUR SETTINGS" : "MIPANGILIO YAKO"}</p>
        <h2 className="mt-2 font-serif text-2xl text-[#263b30]">{english ? "Notification preferences" : "Mipangilio ya arifa"}</h2>
        <p className="mt-2 text-sm leading-6 text-[#667168]">{english ? "Choose which church update categories you want in your inbox. These settings control church announcements, planned ministry activity notices and published event notifications. They do not change email campaign consent." : "Chagua aina za taarifa za kanisa unazotaka kwenye arifa. Mipangilio hii hudhibiti matangazo ya kanisa, taarifa za shughuli za huduma zilizopangwa na arifa za matukio yaliyochapishwa. Haibadilishi ridhaa ya kupokea kampeni za barua pepe."}</p>
      </div>
      <div className="divide-y divide-[#edf0ea]">
        {rows.map((row) => (
          <label key={row.key} className="flex cursor-pointer items-start justify-between gap-4 py-4">
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-[#34483b]">{row.title}</span>
              <span className="mt-1 block text-xs leading-5 text-[#778078]">{row.description}</span>
            </span>
            <input
              type="checkbox"
              checked={values[row.key]}
              disabled={busy}
              onChange={(event) => setValues((current) => ({ ...current, [row.key]: event.target.checked }))}
              className="mt-1 h-4 w-4 shrink-0 accent-[#315b46]"
            />
          </label>
        ))}
      </div>
      <p className="mt-3 text-xs leading-5 text-[#8a927f]">{english ? "Personal account security and service-request updates remain enabled. These settings do not change email campaign consent." : "Taarifa binafsi za usalama wa akaunti na maombi yako kwa kanisa zitaendelea kutumwa. Mipangilio hii haibadilishi ridhaa ya kupokea barua pepe za kampeni."}</p>
      {message && <p role={messageError ? "alert" : "status"} aria-live={messageError ? "assertive" : "polite"} className="mt-4 text-xs text-[#53645a]">{message}</p>}
      <button type="button" onClick={() => void save()} disabled={busy} className="mt-5 bg-[#173d30] px-5 py-3 text-xs font-semibold text-white disabled:opacity-50">
        {busy ? (english ? "Saving..." : "Inahifadhi...") : (english ? "Save preferences" : "Hifadhi mipangilio")}
      </button>
    </section>
  );
}
