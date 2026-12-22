import { Suspense } from "react";
import WaitlistConfirmation from "./WaitlistConfirmation";
export default function WaitlistConfirmationPage() {
  return <Suspense fallback={<main className="min-h-screen bg-[#f6f6f2] px-5 py-16 text-[#263b30]"><div className="mx-auto max-w-xl border border-[#e1e3dc] bg-white p-8 text-sm">Loading confirmation…</div></main>}><WaitlistConfirmation /></Suspense>;
}
