import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession, hasPermission } from "@/lib/auth/guards";
import { listMyServiceRequestsPage } from "@/modules/service-requests/infrastructure/repository";
import { getMemberLinkedToUser } from "@/modules/attendance/infrastructure/repository";
import MemberServiceRequestCenter from "@/modules/service-requests/presentation/MemberServiceRequestCenter";

export const runtime = "nodejs";

export default async function MemberRequestsPage({ searchParams }: { searchParams: Promise<{ type?: string; page?: string }> }) {
  const session = await requireSession();
  if (!(await hasPermission(session.user.id, "service_requests", ["create"]))) redirect("/member");
  const params = await searchParams;
  const requestedPage = Math.max(1, Math.min(100000, Number.parseInt(params.page ?? "1", 10) || 1));
  const [requestPage, member] = await Promise.all([
    listMyServiceRequestsPage(session.user.id, requestedPage),
    getMemberLinkedToUser(session.user.id),
  ]);
  const english = member?.preferred_locale === "en";
  const initialRequestType = params.type === "membership_correction" ? "membership_correction" : undefined;
  return (
    <main className="min-h-screen bg-[#f4f6f2] px-5 py-8 text-[#263b30] sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/member" className="text-xs text-[#7b847c]">← {english ? "Back to member dashboard" : "Rudi kwenye dashibodi"}</Link>
        <header className="mt-7 border-b border-[#dfe4dc] pb-6">
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">FPCT ARARAT CITY CHURCH · SINGIDA</p>
          <h1 className="mt-2 font-serif text-4xl">{english ? "My service requests" : "Maombi yangu ya huduma"}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-[#6c766e]">
            {english
              ? "Submit church service requests and follow each step without visiting the office. Your personal information is visible only to authorized leaders."
              : "Tuma maombi ya huduma za kanisa na ufuatilie kila hatua bila kufika ofisini. Taarifa zako binafsi zitaonekana kwa viongozi wenye ruhusa husika pekee."}
          </p>
        </header>
        <MemberServiceRequestCenter requests={requestPage.items} totalRequests={requestPage.total} currentPage={requestPage.page} totalPages={requestPage.totalPages} language={english ? "en" : "sw"} initialRequestType={initialRequestType} />
      </div>
    </main>
  );
}
