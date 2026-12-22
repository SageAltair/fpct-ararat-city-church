"use client";

import Link from "next/link";
import { useState } from "react";

export default function ResetPasswordForm({ token, language }: { token: string; language: "sw" | "en" }) {
  const t = (sw: string, en: string) => language === "sw" ? sw : en;
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [complete, setComplete] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setComplete(false);
    if (!token) { setMessage(t("Kiungo hiki cha nenosiri si halali au muda wake umeisha.", "The password link is invalid or expired.")); return; }
    if (password.length < 12) { setMessage(t("Nenosiri lazima liwe na angalau herufi 12.", "Use at least 12 characters.")); return; }
    if (password !== confirm) { setMessage(t("Manenosiri hayalingani.", "The passwords do not match.")); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/reset-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, newPassword: password }) });
      if (!response.ok) throw new Error(t("Kiungo hiki si halali au muda wake umeisha. Omba kiungo kipya.", "This link is invalid or expired. Request a new link."));
      setMessage(t("Nenosiri limebadilishwa na barua pepe imethibitishwa. Sasa unaweza kuingia.", "Password updated and email confirmed. You can now sign in."));
      setComplete(true);
      setPassword("");
      setConfirm("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("Kuweka nenosiri kumeshindikana.", "Password setup failed."));
    } finally { setBusy(false); }
  }

  return <form onSubmit={submit} className="mt-7 space-y-4">
    <label className="block text-xs font-semibold">{t("Nenosiri jipya", "New password")}<input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={password} onChange={event => setPassword(event.target.value)} className="mt-2 w-full border border-[#dfe3dc] p-3 text-sm"/></label>
    <label className="block text-xs font-semibold">{t("Thibitisha nenosiri", "Confirm password")}<input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={confirm} onChange={event => setConfirm(event.target.value)} className="mt-2 w-full border border-[#dfe3dc] p-3 text-sm"/></label>
    <button disabled={busy || !token} className="w-full bg-[#173d30] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? t("Inahifadhi…", "Saving…") : t("Weka nenosiri", "Set password")}</button>
    {message && <p role={complete ? "status" : "alert"} className="text-sm text-[#536b58]">{message}</p>}
    {complete && <Link href="/login" className="block w-full bg-[#173d30] px-5 py-3 text-center text-sm font-semibold text-white">{t("Ingia kwenye akaunti yako", "Sign in to your account")}</Link>}
  </form>;
}
