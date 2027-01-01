"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function MemberPrayerForm({ language = "en" }: { language?: "sw" | "en" }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);
  const [busy, setBusy] = useState(false);
  const en = language === "en";
  const t = en ? {
    topic: "Prayer topic", request: "Share what you would like the church to pray for.",
    pastoral: "Pastoral team only", leadership: "Church leadership",
    submit: "Submit prayer request", submitting: "Submitting…",
    success: "Your prayer request has been submitted.", error: "Could not submit request.",
  } : {
    topic: "Mada ya maombi", request: "Eleza jambo unalotaka kanisa liombee.",
    pastoral: "Timu ya kichungaji pekee", leadership: "Uongozi wa kanisa",
    submit: "Tuma ombi la maombi", submitting: "Inatuma…",
    success: "Ombi lako la maombi limetumwa.", error: "Ombi halikuweza kutumwa.",
  };

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setMessage("");
    setMessageError(false);
    const data = new FormData(form);
    try {
      const response = await fetch("/api/care/prayer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: String(data.get("subject")),
          requestText: String(data.get("requestText")),
          confidentiality: String(data.get("confidentiality")),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? t.error);
      form.reset();
      setMessage(t.success);
      router.refresh();
    } catch (error) {
      setMessageError(true);
      setMessage(error instanceof Error ? error.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-3">
      <input name="subject" required minLength={2} maxLength={160} placeholder={t.topic}
        className="w-full border border-[#e1e3dc] px-4 py-3 text-sm" />
      <textarea name="requestText" required minLength={5} maxLength={5000} rows={5}
        placeholder={t.request} className="w-full border border-[#e1e3dc] px-4 py-3 text-sm" />
      <select name="confidentiality" className="w-full border border-[#e1e3dc] bg-white px-4 py-3 text-sm">
        <option value="pastoral">{t.pastoral}</option>
        <option value="leadership">{t.leadership}</option>
      </select>
      <button disabled={busy} className="bg-[#173d30] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">
        {busy ? t.submitting : t.submit}
      </button>
      {message && <p role={messageError ? "alert" : "status"} aria-live={messageError ? "assertive" : "polite"} className="text-sm text-[#41634a]">{message}</p>}
    </form>
  );
}
