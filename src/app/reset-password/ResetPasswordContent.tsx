"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import ResetPasswordForm from "./ResetPasswordForm";

export default function ResetPasswordContent({ token, invalidLink }: { token: string; invalidLink: boolean }) {
  const pathname=usePathname();
  const router=useRouter();
  const localeMatch=pathname.match(/^\/(sw|en)(?=\/|$)/);
  const [language, setLanguage] = useState<"sw" | "en">((localeMatch?.[1] as "sw"|"en"|undefined)??"sw");
  function chooseLanguage(next:"sw"|"en") {
    setLanguage(next);
    const path=localeMatch?pathname.replace(/^\/(sw|en)(?=\/|$)/,""):pathname;
    // Preserve one-time reset tokens and other URL state when switching language.
    router.push(`/${next}${path}${window.location.search}${window.location.hash}`);
  }
  const t = (sw: string, en: string) => language === "sw" ? sw : en;
  return <main className="flex min-h-screen items-center justify-center bg-[#f6f6f2] px-5 py-12 text-[#263b30]"><section className="w-full max-w-md border border-[#e1e3dc] bg-white p-7 sm:p-9">
    <div className="flex justify-end gap-2" aria-label={t("Chagua lugha", "Choose language")}><button type="button" aria-pressed={language === "sw"} onClick={() => chooseLanguage("sw")} className="border px-3 py-1 text-xs">SW</button><button type="button" aria-pressed={language === "en"} onClick={() => chooseLanguage("en")} className="border px-3 py-1 text-xs">EN</button></div>
    <p className="mt-5 text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">FPCT Ararat City Church</p><h1 className="mt-3 font-serif text-3xl">{t("Weka nenosiri la akaunti yako", "Set your portal password")}</h1>
    <p className="mt-3 text-sm leading-6 text-[#6c766e]">{t("Chagua nenosiri imara lenye angalau herufi 12. Kutumia kiungo hiki salama kunathibitisha umiliki wa barua pepe yako na kuwasha akaunti ya mshirika.", "Choose a strong password of at least 12 characters. Submitting this secure link confirms control of your email address and activates your member portal account.")}</p>
    {invalidLink && <p className="mt-4 bg-red-50 p-3 text-sm text-red-800">{t("Kiungo hiki cha nenosiri si halali au muda wake umeisha. Omba ofisi ya kanisa ikutumie mwaliko mpya.", "This password link is invalid or expired. Request a new invitation from the church office.")}</p>}
    <ResetPasswordForm token={token} language={language}/>
  </section></main>;
}
