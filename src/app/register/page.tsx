"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { authClient } from "@/lib/auth/client";
import { usePathname, useRouter } from "next/navigation";

export default function RegisterPage() {
  const pathname=usePathname();
  const router=useRouter();
  const localeMatch=pathname.match(/^\/(sw|en)(?=\/|$)/);
  const localeHref=(href:string)=>localeMatch?`/${localeMatch[1]}${href}`:href;
  function chooseLanguage(next:"sw"|"en") {
    setLanguage(next);
    const path=localeMatch?pathname.replace(/^\/(sw|en)(?=\/|$)/,""):pathname;
    router.push(`/${next}${path}`);
  }
  const [language, setLanguage] = useState<"sw" | "en">((localeMatch?.[1] as "sw"|"en"|undefined)??"sw");
  const t = (sw: string, en: string) => language === "sw" ? sw : en;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setMessage("");
    if (password.length < 12) { setError(t("Tumia angalau herufi 12.", "Use at least 12 characters.")); return; }
    if (password !== confirm) { setError(t("Manenosiri hayalingani.", "Passwords do not match.")); return; }
    setBusy(true);
    try {
      const eligibility = await fetch("/api/registration/eligibility", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: email.trim().toLowerCase() }) });
      const eligibilityResult = await eligibility.json().catch(() => null);
      if (!eligibility.ok || !eligibilityResult?.eligible) throw new Error(eligibilityResult?.error || t("Usajili wa umma haupatikani kwa sasa. Wasiliana na ofisi ya kanisa.", "Public registration is currently unavailable. Contact the church office."));
      const result = await authClient.signUp.email({
        name: name.trim(), email: email.trim().toLowerCase(), password, callbackURL: "/member",
      });
      if (result.error) throw new Error(t("Usajili haukukamilika. Hakiki taarifa zako na ujaribu tena.", "Registration could not be completed. Check your details and try again."));
      setPassword(""); setConfirm("");
      setMessage(t("Akaunti imeundwa. Fungua barua pepe yako na uthibitishe anuani kabla ya kuingia.", "Account created. Check your email and verify your address before signing in."));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Usajili haukufanikiwa.", "Registration failed."));
    } finally { setBusy(false); }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f6f2] px-5 py-10 text-[#263b30]">
      <section className="w-full max-w-lg rounded-[24px] border border-[#e1e5dc] bg-white p-7 shadow-[0_24px_80px_rgba(24,61,50,.07)] sm:p-10">
        <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">FPCT ARARAT CITY CHURCH · SINGIDA</p>
        <div className="mb-3 flex justify-end gap-2" aria-label={t("Chagua lugha", "Choose language")}><button type="button" aria-pressed={language==="sw"} onClick={()=>chooseLanguage("sw")} className="border px-3 py-1 text-xs">SW</button><button type="button" aria-pressed={language==="en"} onClick={()=>chooseLanguage("en")} className="border px-3 py-1 text-xs">EN</button></div>
        <h1 className="mt-3 font-serif text-4xl">{t("Fungua akaunti", "Create an account")}</h1>
        <p className="mt-3 text-sm leading-6 text-[#6c766e]">{t("Tumia barua pepe iliyorekodiwa kwenye taarifa zako za ushirika. Akaunti itapewa ruhusa za mshirika baada ya kuthibitisha barua pepe na kuunganisha rekodi yako.", "Use the email recorded on your church membership profile. Member access is granted only after email verification and a successful record match.")}</p>
        <form onSubmit={submit} className="mt-7 space-y-4">
          <label className="block text-xs font-semibold">{t("Jina kamili", "Full name")}
            <input required maxLength={120} autoComplete="name" value={name} onChange={e=>setName(e.target.value)} className="mt-2 w-full rounded-lg border border-[#dfe4dc] px-3 py-3 text-sm outline-none focus:border-[#315b46]"/>
          </label>
          <label className="block text-xs font-semibold">{t("Barua pepe", "Email")}
            <input required type="email" maxLength={254} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 w-full rounded-lg border border-[#dfe4dc] px-3 py-3 text-sm outline-none focus:border-[#315b46]"/>
          </label>
          <label className="block text-xs font-semibold">{t("Nenosiri", "Password")}
            <input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 w-full rounded-lg border border-[#dfe4dc] px-3 py-3 text-sm outline-none focus:border-[#315b46]"/>
            <span className="mt-1 block font-normal text-[#899188]">{t("Angalau herufi 12.", "At least 12 characters.")}</span>
          </label>
          <label className="block text-xs font-semibold">{t("Thibitisha nenosiri", "Confirm password")}
            <input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} className="mt-2 w-full rounded-lg border border-[#dfe4dc] px-3 py-3 text-sm outline-none focus:border-[#315b46]"/>
          </label>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          {message && <p role="status" className="rounded-lg bg-[#eef5ed] p-3 text-sm leading-6 text-[#3d6346]">{message}</p>}
          <button disabled={busy} className="w-full rounded-lg bg-[#173d30] px-5 py-3.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? t("Inatengeneza akaunti…", "Creating account…") : t("Tengeneza akaunti", "Create account")}</button>
        </form>
        <p className="mt-6 text-center text-sm text-[#788178]">{t("Tayari una akaunti?", "Already registered?")} <Link href={localeHref("/login")} className="font-semibold text-[#315b46] underline underline-offset-4">{t("Ingia", "Sign in")}</Link></p>
        <p className="mt-5 text-center text-[11px] leading-5 text-[#929a91]">{t("Ikiwa barua pepe yako haipo kwenye rekodi za kanisa, wasiliana na ofisi.", "If your email is not on your church record, contact the church office.")}</p>
      </section>
    </main>
  );
}
