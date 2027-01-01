"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import ForgotPasswordForm from "./ForgotPasswordForm";
import ResendVerificationForm from "./ResendVerificationForm";

export default function LoginPage() {
  const pathname=usePathname();
  const localeMatch=pathname.match(/^\/(sw|en)(?=\/|$)/);
  const localeHref=(href:string)=>localeMatch?`/${localeMatch[1]}${href}`:href;
  const [language, setLanguage] = useState<"sw" | "en">((localeMatch?.[1] as "sw"|"en"|undefined)??"sw");
  const t = (sw: string, en: string) => language === "sw" ? sw : en;
  const router = useRouter();
  function chooseLanguage(next:"sw"|"en") {
    setLanguage(next);
    const path=localeMatch?pathname.replace(/^\/(sw|en)(?=\/|$)/,""):pathname;
    router.push(`/${next}${path}`);
  }
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNeedsVerification(false);
    setLoading(true);
    try {
      const result = await authClient.signIn.email({ email: email.trim(), password });
      if (result.error) {
        const code = String(result.error.code ?? "").toUpperCase();
        const status = Number(result.error.status ?? 0);
        const unverified = code === "EMAIL_NOT_VERIFIED";
        setNeedsVerification(unverified);
        if (unverified) {
          setError(t("Thibitisha barua pepe yako kabla ya kuingia.", "Verify your email address before signing in."));
        } else if (status === 401 || code === "INVALID_EMAIL_OR_PASSWORD") {
          setError(t("Barua pepe au nenosiri si sahihi.", "Email or password is incorrect."));
        } else if (status === 429 || code.includes("RATE_LIMIT")) {
          setError(t("Majaribio mengi sana. Subiri kidogo kisha ujaribu tena.", "Too many attempts. Wait a moment, then try again."));
        } else {
          setError(t("Huduma ya kuingia haijaweza kukamilisha ombi. Jaribu tena baada ya muda mfupi.", "The sign-in service could not complete the request. Please try again shortly."));
        }
        return;
      }
      router.replace(localeHref(result.data?.user?.role === "member" ? "/member" : "/admin"));
      router.refresh();
    } catch {
      setError(t("Imeshindikana kuingia. Jaribu tena.", "Unable to sign in. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="fpct-auth min-h-screen bg-[#f4f6f2] px-5 py-8 sm:px-8">
      <div className="mx-auto flex min-h-[calc(100svh-4rem)] w-full max-w-[520px] items-center justify-center">
        <div className="w-full overflow-hidden rounded-[28px] border border-[#e5e9e2] bg-white shadow-[0_24px_80px_rgba(24,61,50,.09)]">
          <section className="flex min-h-[600px] items-center justify-center bg-white px-6 py-12 sm:px-12 lg:px-16">
            <div className="w-full max-w-[390px]">
              <div className="mb-5 flex justify-end gap-2" aria-label={t("Chagua lugha", "Choose language")}><button type="button" aria-pressed={language==="sw"} onClick={()=>chooseLanguage("sw")} className="border px-3 py-1 text-xs">SW</button><button type="button" aria-pressed={language==="en"} onClick={()=>chooseLanguage("en")} className="border px-3 py-1 text-xs">EN</button></div>
              <div className="mb-9">
                <p className="text-xs font-medium text-[#8a927f]">{t("Huduma za kanisa", "Church administration")}</p>
                <h2 className="mt-2 font-serif text-4xl tracking-[-.04em] text-[#203b30]">{t("Ingia", "Sign in")}</h2>
                <p className="mt-2 text-sm text-[#788178]">{t("Tumia akaunti yako ya kanisa kuendelea.", "Use your church account to continue.")}</p>
              </div>

              <form className="space-y-5" onSubmit={handleSubmit}>
                <label className="block">
                  <span className="mb-2 block text-xs font-semibold text-[#34483c]">{t("Barua pepe", "Email address")}</span>
                  <input autoComplete="username" className="h-12 w-full rounded-xl border border-[#dfe4dc] bg-[#fbfcfa] px-4 text-sm text-[#24382e] outline-none transition placeholder:text-[#a0a69e] hover:border-[#aab6a9] focus:border-[#315b46] focus:bg-white focus:ring-4 focus:ring-[#315b46]/[.08]" type="email" placeholder="name@example.com" required value={email} onChange={(event) => setEmail(event.target.value)} />
                </label>
                <label className="block">
                  <span className="mb-2 block text-xs font-semibold text-[#34483c]">{t("Nenosiri", "Password")}</span>
                  <input autoComplete="current-password" className="h-12 w-full rounded-xl border border-[#dfe4dc] bg-[#fbfcfa] px-4 text-sm text-[#24382e] outline-none transition placeholder:text-[#a0a69e] hover:border-[#aab6a9] focus:border-[#315b46] focus:bg-white focus:ring-4 focus:ring-[#315b46]/[.08]" type="password" placeholder={t("Weka nenosiri lako", "Enter your password")} required value={password} onChange={(event) => setPassword(event.target.value)} />
                </label>
                {error ? <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}
                <button className="flex h-12 w-full items-center justify-center rounded-xl bg-[#173d30] px-5 text-sm font-semibold text-white transition hover:bg-[#285541] focus-visible:outline-offset-4 disabled:cursor-not-allowed disabled:opacity-60" disabled={loading} type="submit">
                  {loading ? t("Inaingia…", "Signing in…") : t("Ingia", "Sign in")}
                </button>
              </form>
              {needsVerification ? <div className="mt-4"><ResendVerificationForm language={language} /></div> : null}
              <div className="mt-6 border-t border-[#edf0ea] pt-5"><ForgotPasswordForm language={language} /></div>
              <p className="mt-6 text-center text-sm text-[#788178]">{t("Huna akaunti?", "No account yet?")} <Link href={localeHref("/register")} className="font-semibold text-[#315b46] underline underline-offset-4">{t("Jisajili", "Register")}</Link></p>
              <p className="mt-8 text-center text-[11px] text-[#9aa198]">{t("Ufikiaji wa mshirika unahitaji barua pepe iliyothibitishwa inayolingana na rekodi hai ya kanisa.", "Member access requires a verified email matching an active church record.")}</p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
