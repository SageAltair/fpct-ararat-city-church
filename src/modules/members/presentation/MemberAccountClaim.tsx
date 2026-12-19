"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import MemberSignOutButton from "./MemberSignOutButton";

export default function MemberAccountClaim({ email, verified }: { email: string; verified: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function claim() {
    setBusy(true); setMessage(""); setError("");
    try {
      const response = await fetch("/api/members/me/claim", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Account linking failed.");
      setMessage(result.alreadyLinked
        ? "Akaunti yako tayari imeunganishwa. / Your account is already linked."
        : "Akaunti imeunganishwa na taarifa zako za ushirika. / Your account is now linked to your church record.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Imeshindikana kuunganisha akaunti. / Could not link account.");
    } finally { setBusy(false); }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f6f2] px-5 py-10 text-[#263b30]">
      <section className="w-full max-w-xl rounded-[24px] border border-[#e1e5dc] bg-white p-7 shadow-[0_24px_80px_rgba(24,61,50,.07)] sm:p-10">
        <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">FPCT ARARAT CITY CHURCH · SINGIDA</p>
        <h1 className="mt-3 font-serif text-4xl">Unganisha akaunti yako / Link your account</h1>
        <p className="mt-4 text-sm leading-7 text-[#68746b]">Umeingia kwa kutumia <strong>{email}</strong>. Ili kuona taarifa za ushirika, barua pepe hii lazima ilingane na barua pepe iliyo kwenye rekodi yako ya kanisa. / You are signed in as <strong>{email}</strong>. To access member services, this verified email must match the email on your church record.</p>
        <div className="mt-6 rounded-xl border border-[#e6e9e2] bg-[#f8f9f6] p-4">
          <p className="text-xs font-semibold text-[#405347]">Usalama wa akaunti / Account security</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5 text-[#748075]">
            <li>Barua pepe iliyothibitishwa pekee ndiyo inakubalika. / Only a verified email is accepted.</li>
            <li>Rekodi moja tu ya mshirika inaweza kuunganishwa. / Exactly one member record must match.</li>
            <li>Rekodi rasmi hazibadilishwi na hatua hii. / This does not edit official church records.</li>
          </ul>
        </div>
        {!verified ? <p className="mt-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Thibitisha barua pepe yako kwanza. / Verify your email address first.</p> : (
          <button type="button" disabled={busy} onClick={claim} className="mt-6 w-full rounded-lg bg-[#173d30] px-5 py-3.5 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? "Inaunganisha… / Linking…" : "Tafuta na unganisha rekodi yangu / Find and link my record"}
          </button>
        )}
        {message && <p role="status" className="mt-4 rounded-lg bg-[#eef5ed] p-3 text-sm text-[#3d6346]">{message}</p>}
        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm leading-6 text-red-800">{error}</p>}
        <p className="mt-6 text-xs leading-5 text-[#899188]">Ikiwa barua pepe haifanani au kuna rekodi zinazojirudia, wasiliana na ofisi ya kanisa ili isahihishwe. / If the email does not match or duplicate records exist, contact the church office for correction.</p>
        <div className="mt-6 flex items-center justify-between border-t border-[#edf0ea] pt-5 text-xs">
          <Link href="/" className="font-semibold text-[#315b46]">Tovuti ya kanisa / Church website</Link>
          <MemberSignOutButton />
        </div>
      </section>
    </main>
  );
}
