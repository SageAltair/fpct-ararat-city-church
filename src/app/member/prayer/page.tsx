import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession, hasPermission } from "@/lib/auth/guards";
import { getMemberLinkedToUser } from "@/modules/attendance/infrastructure/repository";
import { getMyPrayerRequestsPage } from "@/modules/care/infrastructure/repository";
import MemberPrayerForm from "@/modules/care/presentation/MemberPrayerForm";

export const runtime = "nodejs";

export default async function MemberPrayerPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const session = await requireSession();
  if (!(await hasPermission(session.user.id, "prayer_requests", ["create"]))) redirect("/member/profile");
  const params = await searchParams;
  const requestedPage = Math.max(1, Math.min(100000, Number.parseInt(params.page ?? "1", 10) || 1));
  const [member, requestPage] = await Promise.all([
    getMemberLinkedToUser(session.user.id),
    getMyPrayerRequestsPage(session.user.id, requestedPage),
  ]);
  const requests = requestPage.items;
  const en = member?.preferred_locale === "en";
  const t = en ? {
    back: "Member dashboard", eyebrow: "PASTORAL CARE", title: "Prayer requests",
    intro: "Share a prayer need with the church. Your requests remain private to you and authorized pastoral staff.",
    yours: "Your requests", empty: "You have not submitted a prayer request yet.",
    ref: "Reference", pastoral: "Pastoral team only", leadership: "Church leadership",
    response: "Message from the pastoral team", submitted: "Submitted",
    open: "Received", praying: "Being prayed for", answered: "Answered", closed: "Closed", previous: "Previous", next: "Next",
  } : {
    back: "Dashibodi ya mshirika", eyebrow: "HUDUMA YA KICHUNGAJI", title: "Maombi ya maombi",
    intro: "Shiriki hitaji lako la maombi na kanisa. Maombi yako yanaonekana kwako na wahudumu wa kichungaji walioidhinishwa pekee.",
    yours: "Maombi yako", empty: "Bado hujatuma ombi la maombi.",
    ref: "Namba ya kumbukumbu", pastoral: "Timu ya kichungaji pekee", leadership: "Uongozi wa kanisa",
    response: "Ujumbe kutoka kwa timu ya kichungaji", submitted: "Tarehe ya kutuma",
    open: "Yamepokelewa", praying: "Yanaombewa", answered: "Yamejibiwa", closed: "Yamefungwa", previous: "Yaliyotangulia", next: "Yanayofuata",
  };
  const status = (value: string) => ({
    open: t.open, praying: t.praying, answered: t.answered, closed: t.closed,
  }[value] || value);
  const locale = en ? "en-TZ" : "sw-TZ";

  return (
    <main className="min-h-screen bg-[#f6f6f2] px-5 py-12 text-[#263b30]">
      <div className="mx-auto max-w-3xl border border-[#e1e3dc] bg-white p-6 sm:p-10">
        <Link href="/member" className="text-xs text-[#7b847c]">← {t.back}</Link>
        <p className="mt-7 text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">FPCT ARARAT CITY CHURCH · SINGIDA</p>
        <p className="mt-7 text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">{t.eyebrow}</p>
        <h1 className="mt-2 font-serif text-4xl">{t.title}</h1>
        <p className="mt-3 text-sm leading-6 text-[#6c766e]">{t.intro}</p>
        <MemberPrayerForm language={en ? "en" : "sw"} />
        <div className="mt-10 border-t border-[#edf0ea] pt-6">
          <h2 className="font-serif text-2xl">{t.yours}</h2>
          <div className="mt-4 space-y-3">
            {requests.map((p: {
              id: string; subject: string; request_text: string; request_number: string;
              status: string; confidentiality: string; member_response: string | null; created_at: string;
            }) => (
              <article key={p.id} className="border border-[#edf0ea] p-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="min-w-0 text-sm font-semibold [overflow-wrap:anywhere]">{p.subject}</p>
                  <span className="text-[10px] font-semibold uppercase text-[#58705d]">{status(p.status)}</span>
                </div>
                <p className="mt-2 min-w-0 whitespace-pre-wrap text-sm leading-6 text-[#667168] [overflow-wrap:anywhere]">{p.request_text}</p>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-[#899188]">
                  <span>{t.ref}: {p.request_number}</span>
                  <span>{p.confidentiality === "pastoral" ? t.pastoral : t.leadership}</span>
                  <span>{t.submitted}: {new Date(p.created_at).toLocaleDateString(locale, { dateStyle: "medium", timeZone: "Africa/Dar_es_Salaam" })}</span>
                </div>
                {p.member_response && (
                  <div className="mt-4 border-l-2 border-[#8da78f] bg-[#f5f8f3] px-4 py-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#58705d]">{t.response}</p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#526458]">{p.member_response}</p>
                  </div>
                )}
              </article>
            ))}
            {requests.length === 0 && <p className="text-sm text-[#899188]">{t.empty}</p>}
          </div>
          {requestPage.totalPages > 1 && <nav aria-label={en ? "Prayer request pages" : "Kurasa za maombi"} className="mt-5 flex items-center justify-between border-t border-[#edf0ea] pt-4">
            <span className="text-xs text-[#899188]">{requestPage.page} / {requestPage.totalPages} · {requestPage.total}</span>
            <div className="flex gap-2">
              {requestPage.page > 1 ? <Link rel="prev" href={"/member/prayer?page=" + (requestPage.page - 1)} className="border border-[#dfe4dc] px-3 py-2 text-xs font-semibold">{t.previous}</Link> : <span aria-disabled="true" className="border border-[#edf0ea] px-3 py-2 text-xs text-[#a0a79f]">{t.previous}</span>}
              {requestPage.page < requestPage.totalPages ? <Link rel="next" href={"/member/prayer?page=" + (requestPage.page + 1)} className="border border-[#dfe4dc] px-3 py-2 text-xs font-semibold">{t.next}</Link> : <span aria-disabled="true" className="border border-[#edf0ea] px-3 py-2 text-xs text-[#a0a79f]">{t.next}</span>}
            </div>
          </nav>}
        </div>
      </div>
    </main>
  );
}
