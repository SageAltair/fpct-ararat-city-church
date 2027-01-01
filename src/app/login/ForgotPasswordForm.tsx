"use client";

import { FormEvent, useState } from "react";

export default function ForgotPasswordForm({ language }: { language: "sw" | "en" }) {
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
      const response = await fetch("/api/auth/request-password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          email: email.trim(),
          redirectTo: window.location.origin + "/reset-password",
        }),
      });
      const contentType = response.headers.get("content-type") ?? "";
      if (response.redirected || !contentType.toLowerCase().includes("application/json")) {
        throw new Error(t(
          "Ulinzi wa staging umeelekeza ombi nje ya mfumo. Fungua kiungo cha staging kilichoidhinishwa kisha ujaribu tena.",
          "Staging access protection redirected the request. Open the approved staging link, complete its access check, then try again.",
        ));
      }
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.status !== true) {
        const message = response.status === 429
          ? t("Majaribio mengi sana. Subiri kidogo kisha ujaribu tena.", "Too many attempts. Wait a moment, then try again.")
          : response.status >= 500
            ? t("Huduma ya barua pepe haipatikani kwa sasa. Jaribu tena baadaye.", "The email service is unavailable right now. Please try again later.")
            : t("Seva haikuweza kushughulikia ombi hili. Jaribu tena.", "The server could not process this request. Please try again.");
        throw new Error(message);
      }
      setMessage(t("Ikiwa akaunti ipo kwa anwani hiyo, kiungo cha kubadilisha nenosiri kimetumwa.", "If an account exists for that address, a reset link has been sent."));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Imeshindikana kuomba kiungo kipya. Jaribu tena.", "Unable to request a reset link. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="group">
      <summary className="cursor-pointer list-none text-right text-xs font-semibold text-[#315b46] transition hover:text-[#a18450] [&::-webkit-details-marker]:hidden">
        {t("Umesahau nenosiri?", "Forgot password?")}
      </summary>
      <form className="mt-5 space-y-3" onSubmit={submit}>
        <label className="block">
          <span className="mb-2 block text-xs font-semibold text-[#34483c]">{t("Barua pepe ya akaunti", "Account email address")}</span>
          <input
            autoComplete="email"
            className="h-[48px] w-full border border-[#dcded6] bg-white px-4 text-sm outline-none transition focus:border-[#315b46] focus:ring-2 focus:ring-[#315b46]/10"
            type="email"
            placeholder="name@example.com"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <button
          className="h-[48px] w-full border border-[#315b46] text-sm font-semibold text-[#315b46] transition hover:bg-[#f1f4ef] disabled:opacity-60"
          disabled={busy}
          type="submit"
        >
          {busy ? t("Inatuma…", "Sending…") : t("Tuma kiungo cha kubadilisha nenosiri", "Send reset link")}
        </button>
        {message ? <p role="status" className="text-xs leading-5 text-[#536b58]">{message}</p> : null}
        {error ? <p role="alert" className="text-xs leading-5 text-red-700">{error}</p> : null}
      </form>
    </details>
  );
}
