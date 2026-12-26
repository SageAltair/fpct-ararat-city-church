import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession, hasPermission } from "@/lib/auth/guards";
import { getMemberAttendanceHistoryPage, getMemberLinkedToUser } from "@/modules/attendance/infrastructure/repository";

export const runtime = "nodejs";

const sessionTypes: Record<string, { sw: string; en: string }> = {
  sunday_service: { sw: "Ibada ya Jumapili", en: "Sunday service" },
  midweek_service: { sw: "Ibada ya katikati ya wiki", en: "Midweek service" },
  prayer_meeting: { sw: "Mkutano wa maombi", en: "Prayer meeting" },
  bible_study: { sw: "Kujifunza Biblia", en: "Bible study" },
  ministry_meeting: { sw: "Mkutano wa huduma", en: "Ministry meeting" },
  special_event: { sw: "Tukio maalumu", en: "Special event" },
  other: { sw: "Nyingine", en: "Other" },
};

function formatDate(value: string, locale: "sw-TZ" | "en-TZ") {
  return new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString(locale, {
    day: "numeric", month: "long", year: "numeric",
  });
}

export default async function MemberAttendancePage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const session = await requireSession();
  if (!(await hasPermission(session.user.id, "attendance", ["read_own"]))) redirect("/member");

  const member = await getMemberLinkedToUser(session.user.id);
  if (!member) redirect("/member/profile");
  const params = await searchParams;
  const requestedPage = Math.max(1, Math.min(100000, Number.parseInt(params.page ?? "1", 10) || 1));
  const historyPage = await getMemberAttendanceHistoryPage(member.id, requestedPage);
  const history = historyPage.items;
  const english = member.preferred_locale === "en";
  const locale = english ? "en-TZ" : "sw-TZ";
  const copy = english
    ? { back: "Back to member dashboard", eyebrow: "MY CHURCH JOURNEY", title: "My attendance", intro: "A personal record of the services and gatherings you have attended.", total: "Total attendances", latest: "Most recent attendance", list: "Attendance history", emptyTitle: "Your attendance history is empty", empty: "When your attendance is recorded at a church service or gathering, it will appear here.", recorded: "Recorded", noDate: "No attendance recorded yet.", previous: "Previous", next: "Next", page: "Page" }
    : { back: "Rudi kwenye dashibodi", eyebrow: "SAFARI YANGU YA USHIRIKA", title: "Mahudhurio yangu", intro: "Rekodi binafsi ya ibada na mikutano uliyoshiriki.", total: "Jumla ya mahudhurio", latest: "Mahudhurio ya hivi karibuni", list: "Historia ya mahudhurio", emptyTitle: "Bado huna historia ya mahudhurio", empty: "Mahudhurio yako yakirekodiwa katika ibada au mkutano wa kanisa, yataonekana hapa.", recorded: "Imerekodiwa", noDate: "Bado hakuna mahudhurio yaliyorekodiwa.", previous: "Yaliyotangulia", next: "Yanayofuata", page: "Ukurasa" };

  return (
    <main className="min-h-screen bg-[#f6f6f2] px-5 py-10 text-[#263b30] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/member" className="text-xs font-medium text-[#7b847c] hover:text-[#315b46]">← {copy.back}</Link>
        <header className="mt-7 border-b border-[#dfe4dc] pb-7">
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">FPCT ARARAT CITY CHURCH · SINGIDA</p>
          <p className="mt-7 text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">{copy.eyebrow}</p>
          <h1 className="mt-2 font-serif text-4xl sm:text-5xl">{copy.title}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-[#6c766e]">{copy.intro}</p>
        </header>

        <section className="mt-7 grid gap-3 sm:grid-cols-2">
          <article className="border border-[#e1e3dc] bg-white p-5">
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#858d83]">{copy.total}</p>
            <p className="mt-2 font-serif text-4xl">{historyPage.total}</p>
          </article>
          <article className="border border-[#e1e3dc] bg-white p-5">
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#858d83]">{copy.latest}</p>
            <p className="mt-3 text-sm font-semibold">{historyPage.latestSessionDate ? formatDate(historyPage.latestSessionDate, locale) : copy.noDate}</p>
          </article>
        </section>

        <section className="mt-9">
          <h2 className="font-serif text-2xl">{copy.list}</h2>
          {history.length === 0 ? (
            <div className="mt-4 border border-[#e1e3dc] bg-white px-6 py-14 text-center">
              <h3 className="font-serif text-2xl">{copy.emptyTitle}</h3>
              <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#778078]">{copy.empty}</p>
            </div>
          ) : (
            <div className="mt-4 overflow-hidden border border-[#e1e3dc] bg-white">
              <div className="divide-y divide-[#edf0ea]">
                {history.map((item) => (
                  <article key={item.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-5">
                    <div className="min-w-0">
                      <h3 className="font-serif text-xl">{item.title}</h3>
                      <p className="mt-1 text-xs text-[#7b847c]">{sessionTypes[item.session_type]?.[english ? "en" : "sw"] ?? item.session_type}</p>
                      <p className="mt-2 text-xs text-[#7b847c]">{item.venue}</p>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="text-sm font-semibold">{formatDate(item.session_date, locale)}</p>
                      <p className="mt-1 text-[10px] uppercase tracking-wider text-[#849087]">{copy.recorded}</p>
                    </div>
                  </article>
                ))}
              </div>
              {historyPage.totalPages > 1 && <nav aria-label={english ? "Attendance pages" : "Kurasa za mahudhurio"} className="flex items-center justify-between gap-3 border-t border-[#edf0ea] px-5 py-4">
                {historyPage.page > 1 ? <Link href={`/member/attendance?page=${historyPage.page-1}`} rel="prev" className="text-xs font-semibold text-[#315b46] underline underline-offset-4">{copy.previous}</Link> : <span className="text-xs text-[#a0a69f]">{copy.previous}</span>}
                <span className="text-xs text-[#7b847c]">{copy.page} {historyPage.page} / {historyPage.totalPages}</span>
                {historyPage.page < historyPage.totalPages ? <Link href={`/member/attendance?page=${historyPage.page+1}`} rel="next" className="text-xs font-semibold text-[#315b46] underline underline-offset-4">{copy.next}</Link> : <span className="text-xs text-[#a0a69f]">{copy.next}</span>}
              </nav>}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
