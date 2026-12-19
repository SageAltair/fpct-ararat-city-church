"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import ForgotPasswordForm from "./ForgotPasswordForm";
import ResendVerificationForm from "./ResendVerificationForm";

export default function LoginPage() {
  const router = useRouter();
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
        const unverified = result.error.code === "EMAIL_NOT_VERIFIED";
        setNeedsVerification(unverified);
        setError(unverified ? "Verify your email address before signing in." : "Email or password is incorrect.");
        return;
      }
      router.replace(result.data?.user?.role === "member" ? "/member" : "/admin");
      router.refresh();
    } catch {
      setError("Unable to sign in. Please try again.");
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
              <div className="mb-9">
                <p className="text-xs font-medium text-[#8a927f]">Church administration</p>
                <h2 className="mt-2 font-serif text-4xl tracking-[-.04em] text-[#203b30]">Sign in</h2>
                <p className="mt-2 text-sm text-[#788178]">Use your church account to continue.</p>
              </div>

              <form className="space-y-5" onSubmit={handleSubmit}>
                <label className="block">
                  <span className="mb-2 block text-xs font-semibold text-[#34483c]">Email address</span>
                  <input autoComplete="username" className="h-12 w-full rounded-xl border border-[#dfe4dc] bg-[#fbfcfa] px-4 text-sm text-[#24382e] outline-none transition placeholder:text-[#a0a69e] hover:border-[#aab6a9] focus:border-[#315b46] focus:bg-white focus:ring-4 focus:ring-[#315b46]/[.08]" type="email" placeholder="name@example.com" required value={email} onChange={(event) => setEmail(event.target.value)} />
                </label>
                <label className="block">
                  <span className="mb-2 block text-xs font-semibold text-[#34483c]">Password</span>
                  <input autoComplete="current-password" className="h-12 w-full rounded-xl border border-[#dfe4dc] bg-[#fbfcfa] px-4 text-sm text-[#24382e] outline-none transition placeholder:text-[#a0a69e] hover:border-[#aab6a9] focus:border-[#315b46] focus:bg-white focus:ring-4 focus:ring-[#315b46]/[.08]" type="password" placeholder="Enter your password" required value={password} onChange={(event) => setPassword(event.target.value)} />
                </label>
                {error ? <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}
                <button className="flex h-12 w-full items-center justify-center rounded-xl bg-[#173d30] px-5 text-sm font-semibold text-white transition hover:bg-[#285541] focus-visible:outline-offset-4 disabled:cursor-not-allowed disabled:opacity-60" disabled={loading} type="submit">
                  {loading ? "Signing in…" : "Sign in"}
                </button>
              </form>
              {needsVerification ? <div className="mt-4"><ResendVerificationForm /></div> : null}
              <div className="mt-6 border-t border-[#edf0ea] pt-5"><ForgotPasswordForm /></div>
              <p className="mt-6 text-center text-sm text-[#788178]">Huna akaunti? / No account yet? <Link href="/register" className="font-semibold text-[#315b46] underline underline-offset-4">Jisajili / Register</Link></p>
              <p className="mt-8 text-center text-[11px] text-[#9aa198]">Member access requires a verified email matching an active church record.</p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
