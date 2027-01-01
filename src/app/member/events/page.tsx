import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession, hasPermission } from "@/lib/auth/guards";
import { getMemberEventOverview } from "@/modules/events/infrastructure/member-portal";
import EventRegistrationButton from "./EventRegistrationButton";

export const runtime = "nodejs";

function dateLabel(value: string, locale: "sw-TZ" | "en-TZ") {
  return new Date(value).toLocaleString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Africa/Dar_es_Salaam" });
}

const eventTypes: Record<string, { sw: string; en: string }> = {
  service: { sw: "Ibada", en: "Service" }, conference: { sw: "Mkutano mkuu", en: "Conference" },
  fellowship: { sw: "Ushirika", en: "Fellowship" }, training: { sw: "Mafunzo", en: "Training" },
  outreach: { sw: "Uinjilisti", en: "Outreach" }, youth: { sw: "Vijana", en: "Youth" },
  children: { sw: "Watoto", en: "Children" }, general: { sw: "Tukio la jumla", en: "General" },
};

export default async function MemberEventsPage({ searchParams }: { searchParams: Promise<{ upcomingPage?: string; registrationPage?: string }> }) {
  const session = await requireSession();
  if (!(await hasPermission(session.user.id, "events", ["register_own"]))) redirect("/member");
  const params = await searchParams;
  const requestedUpcomingPage = Math.max(1, Math.min(100000, Number.parseInt(params.upcomingPage ?? "1", 10) || 1));
  const requestedRegistrationPage = Math.max(1, Math.min(100000, Number.parseInt(params.registrationPage ?? "1", 10) || 1));
  const overview = await getMemberEventOverview(session.user.id, requestedUpcomingPage, requestedRegistrationPage);
  if (!overview.member) redirect("/member/profile");
  const english = overview.member.preferred_locale === "en";
  const locale = english ? "en-TZ" : "sw-TZ";
  const copy = english
    ? { back: "Back to dashboard", title: "Events & registrations", intro: "Discover upcoming church events, reserve your place and review your registration history.", upcoming: "Upcoming events", history: "My registration history", emptyEvents: "There are no upcoming events open for registration.", emptyHistory: "Your registration history will appear here after you register for an event.", full: "Full", spots: "registered", noLocation: "Location to be announced", previous: "Previous", next: "Next" }
    : { back: "Rudi kwenye dashibodi", title: "Matukio na usajili", intro: "Angalia matukio yajayo ya kanisa, weka nafasi yako na fuatilia historia ya usajili.", upcoming: "Matukio yajayo", history: "Historia ya usajili wangu", emptyEvents: "Hakuna matukio yajayo yaliyo wazi kwa usajili kwa sasa.", emptyHistory: "Historia yako ya usajili itaonekana hapa baada ya kujisajili kwenye tukio.", full: "Nafasi zimejaa", spots: "wamesajiliwa", noLocation: "Mahali patatangazwa", previous: "Yaliyotangulia", next: "Yanayofuata" };

  const statusLabel = (status: string) => status === "attended" ? (english ? "Attended" : "Umehudhuria") : status === "cancelled" ? (english ? "Cancelled" : "Imeghairiwa") : (english ? "Registered" : "Umesajiliwa");

  return <main className="min-h-screen bg-[#f6f6f2] px-5 py-10 text-[#263b30] sm:px-8">
    <div className="mx-auto max-w-5xl">
      <Link href="/member" className="text-xs font-medium text-[#7b847c] hover:text-[#315b46]">← {copy.back}</Link>
      <header className="mt-7 border-b border-[#dfe4dc] pb-7">
        <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">FPCT ARARAT CITY CHURCH · SINGIDA</p>
        <h1 className="mt-7 font-serif text-4xl sm:text-5xl">{copy.title}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-[#6c766e]">{copy.intro}</p>
      </header>
      <section className="mt-9">
        <h2 className="font-serif text-2xl">{copy.upcoming}</h2>
        {overview.events.length === 0 ? <p className="mt-4 border border-[#e1e3dc] bg-white px-6 py-12 text-center text-sm text-[#778078]">{copy.emptyEvents}</p> : <div className="mt-4 grid gap-4 md:grid-cols-2">
          {overview.events.map((event) => {
            const full = event.capacity != null && Number(event.registration_count) + Number(event.offered_count ?? 0) >= Number(event.capacity);
            const already = Boolean(event.my_registration_id);
            return <article key={event.id} className="border border-[#e1e3dc] bg-white p-5 sm:p-6">
              <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#a18450]">{eventTypes[event.event_type]?.[english ? "en" : "sw"] ?? event.event_type}</p>
              <h3 className="mt-2 min-w-0 font-serif text-2xl [overflow-wrap:anywhere]">{event.title}</h3>
              {event.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#6c766e]">{event.description}</p>}
              <p className="mt-4 text-sm font-semibold">{dateLabel(event.starts_at, locale)}</p>
              <p className="mt-1 text-xs text-[#7b847c]">{event.location || copy.noLocation}</p>
              <p className="mt-3 text-xs text-[#7b847c]">{Number(event.registration_count) + Number(event.offered_count ?? 0)}{event.capacity ? " / " + event.capacity : ""} {copy.spots}</p>
              {full && !already && event.my_waitlist_status !== "waiting" && event.my_waitlist_status !== "offered" && <p className="mt-4 text-xs font-semibold text-[#9b5b42]">{copy.full}</p>}
              <EventRegistrationButton eventId={event.id} english={english} registered={already} full={full} waitlistStatus={event.my_waitlist_status ?? null} />
            </article>;
          })}
        </div>}
        {overview.upcomingPagination.totalPages > 1 && <nav aria-label={english ? "Upcoming event pages" : "Kurasa za matukio yajayo"} className="mt-5 flex items-center justify-between border-t border-[#dfe4dc] pt-4">
          <span className="text-xs text-[#7b847c]">{overview.upcomingPagination.page} / {overview.upcomingPagination.totalPages} · {overview.upcomingPagination.total}</span>
          <div className="flex gap-2">
            {overview.upcomingPagination.page > 1 ? <Link rel="prev" href={"/member/events?upcomingPage=" + (overview.upcomingPagination.page - 1) + "&registrationPage=" + overview.registrationPagination.page} className="border border-[#dfe4dc] bg-white px-3 py-2 text-xs font-semibold">{copy.previous}</Link> : <span aria-disabled="true" className="border border-[#edf0ea] px-3 py-2 text-xs text-[#a0a79f]">{copy.previous}</span>}
            {overview.upcomingPagination.page < overview.upcomingPagination.totalPages ? <Link rel="next" href={"/member/events?upcomingPage=" + (overview.upcomingPagination.page + 1) + "&registrationPage=" + overview.registrationPagination.page} className="border border-[#dfe4dc] bg-white px-3 py-2 text-xs font-semibold">{copy.next}</Link> : <span aria-disabled="true" className="border border-[#edf0ea] px-3 py-2 text-xs text-[#a0a79f]">{copy.next}</span>}
          </div>
        </nav>}
      </section>
      <section className="mt-12">
        <h2 className="font-serif text-2xl">{copy.history}</h2>
        {overview.registrations.length === 0 ? <p className="mt-4 border border-[#e1e3dc] bg-white px-6 py-12 text-center text-sm text-[#778078]">{copy.emptyHistory}</p> : <div className="mt-4 divide-y divide-[#edf0ea] border border-[#e1e3dc] bg-white px-5">
          {overview.registrations.map((item) => <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="min-w-0"><h3 className="min-w-0 font-serif text-lg [overflow-wrap:anywhere]">{item.title}</h3><p className="mt-1 text-xs text-[#7b847c]">{dateLabel(item.starts_at, locale)} · {item.location || copy.noLocation}</p></div>
            <span className="border border-[#dfe4dc] px-3 py-1.5 text-xs font-semibold">{statusLabel(item.status)}</span>
          </article>)}
        </div>}
        {overview.registrationPagination.totalPages > 1 && <nav aria-label={english ? "Registration history pages" : "Kurasa za historia ya usajili"} className="mt-5 flex items-center justify-between border-t border-[#dfe4dc] pt-4">
          <span className="text-xs text-[#7b847c]">{overview.registrationPagination.page} / {overview.registrationPagination.totalPages} · {overview.registrationPagination.total}</span>
          <div className="flex gap-2">
            {overview.registrationPagination.page > 1 ? <Link rel="prev" href={"/member/events?upcomingPage=" + overview.upcomingPagination.page + "&registrationPage=" + (overview.registrationPagination.page - 1)} className="border border-[#dfe4dc] bg-white px-3 py-2 text-xs font-semibold">{copy.previous}</Link> : <span aria-disabled="true" className="border border-[#edf0ea] px-3 py-2 text-xs text-[#a0a79f]">{copy.previous}</span>}
            {overview.registrationPagination.page < overview.registrationPagination.totalPages ? <Link rel="next" href={"/member/events?upcomingPage=" + overview.upcomingPagination.page + "&registrationPage=" + (overview.registrationPagination.page + 1)} className="border border-[#dfe4dc] bg-white px-3 py-2 text-xs font-semibold">{copy.next}</Link> : <span aria-disabled="true" className="border border-[#edf0ea] px-3 py-2 text-xs text-[#a0a79f]">{copy.next}</span>}
          </div>
        </nav>}
      </section>
    </div>
  </main>;
}
