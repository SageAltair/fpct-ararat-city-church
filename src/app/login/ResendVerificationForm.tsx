"use client";

import { FormEvent, useState } from "react";

export default function ResendVerificationForm({ language }: { language: "sw" | "en" }) {
  const t = (sw: string, en: string) => language === "sw" ? sw : en;
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/auth/send-verification-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          email: email.trim(),
          callbackURL: window.location.origin + "/login?verified=1",
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.status === false) {
        throw new Error(t("Seva haikuweza kushughulikia ombi hili. Kagua muunganisho na ujaribu tena.", "The server could not process this request. Check your connection and try again."));
      }
      setMessage(t("Ikiwa akaunti inahitaji uthibitisho, barua pepe mpya ya uthibitisho imetumwa. Kagua kisanduku pokezi na folda ya barua taka.", "If the account needs verification, a new verification email has been sent. Check your inbox and spam folder."));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Imeshindikana kutuma barua pepe ya uthibitisho. Jaribu tena.", "Unable to send a verification email. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mt-4 border-t border-[#e1e2da] pt-5">
        <summary className="cursor-pointer text-sm font-semibold text-[#315b46]">{t("Bado hujathibitisha barua pepe yako?", "Have not verified your email?")}</summary>
      <form className="mt-4 space-y-3" onSubmit={submit}>
        <label className="block text-sm font-medium text-[#263b30]">
          {t("Barua pepe ya akaunti", "Account email address")}
          <input
            autoComplete="email"
            className="mt-2 w-full border border-[#d9ded7] px-4 py-3 text-sm outline-none transition focus:border-[#315b46]"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <button
          className="w-full border border-[#315b46] px-4 py-3 text-sm font-semibold text-[#315b46] transition hover:bg-[#f4f7f3] disabled:opacity-60"
          disabled={busy}
          type="submit"
        >
          {busy ? t("Inatuma…", "Sending…") : t("Tuma tena barua pepe ya uthibitisho", "Resend verification email")}
        </button>
        {message ? <p role="status" className="text-sm text-[#536b58]">{message}</p> : null}
        {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
      </form>
    </details>
  );
}
