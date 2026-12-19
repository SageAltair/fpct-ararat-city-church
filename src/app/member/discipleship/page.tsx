import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession, hasPermission } from "@/lib/auth/guards";
import { getMemberLinkedToUser } from "@/modules/attendance/infrastructure/repository";
import { getMyDiscipleship } from "@/modules/care/infrastructure/repository";

export const runtime = "nodejs";

function dateLabel(value: string, locale: "sw-TZ" | "en-TZ") {
  return new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString(locale, {
    day: "numeric", month: "long", year: "numeric",
  });
}

export default async function MemberDiscipleshipPage() {
  const session = await requireSession();
  if (!(await hasPermission(session.user.id, "discipleship", ["read_own"]))) redirect("/member");

  const [member, journeys] = await Promise.all([
    getMemberLinkedToUser(session.user.id),
    getMyDiscipleship(session.user.id),
  ]);
  if (!member) redirect("/member/profile");

  const english = member.preferred_locale === "en";
  const locale = english ? "en-TZ" : "sw-TZ";
  const t = english ? {
    back: "Back to member dashboard", eyebrow: "GROWING IN CHRIST", title: "My discipleship",
    intro: "Follow your spiritual growth journey, see who is walking alongside you and review your recorded mentoring milestones.",
    active: "Active", paused: "Paused", completed: "Completed", withdrawn: "Withdrawn",
    started: "Started", target: "Target date", mentor: "Mentor", checkins: "Mentoring sessions",
    latest: "Latest session", emptyTitle: "No discipleship journey yet",
    empty: "When a church leader enrolls you in a discipleship pathway, your journey will appear here.",
    noMentor: "Not assigned", noTarget: "No target date set",
  } : {
    back: "Rudi kwenye dashibodi", eyebrow: "KUKUA KATIKA KRISTO", title: "Safari yangu ya uanafunzi",
    intro: "Fuatilia safari yako ya ukuaji wa kiroho, mjue mlezi anayesafiri nawe na angalia hatua za malezi zilizorekodiwa.",
    active: "Inaendelea", paused: "Imesitishwa", completed: "Imekamilika", withdrawn: "Imeondolewa",
    started: "Ilianza", target: "Tarehe lengwa", mentor: "Mlezi", checkins: "Mikutano ya malezi",
    latest: "Mkutano wa mwisho", emptyTitle: "Bado huna safari ya uanafunzi",
    empty: "Kiongozi wa kanisa akikujumuisha katika safari ya uanafunzi, taarifa zake zitaonekana hapa.",
    noMentor: "Bado hajapangiwa", noTarget: "Hakuna tarehe lengwa",
  };
  const statusLabel = (status: string) => ({
    active: t.active, paused: t.paused, completed: t.completed, withdrawn: t.withdrawn,
  }[status] || status);

  return (
    <main className="min-h-screen bg-[#f6f6f2] px-5 py-10 text-[#263b30] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/member" className="text-xs font-medium text-[#7b847c] hover:text-[#315b46]">← {t.back}</Link>
        <header className="mt-7 border-b border-[#dfe4dc] pb-7">
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">FPCT ARARAT CITY CHURCH · SINGIDA</p>
          <p className="mt-7 text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">{t.eyebrow}</p>
          <h1 className="mt-2 font-serif text-4xl sm:text-5xl">{t.title}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-[#6c766e]">{t.intro}</p>
        </header>

        {journeys.length === 0 ? (
          <section className="mt-8 border border-[#e1e3dc] bg-white px-6 py-16 text-center">
            <h2 className="font-serif text-2xl">{t.emptyTitle}</h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-[#778078]">{t.empty}</p>
          </section>
        ) : (
          <section className="mt-8 space-y-4">
            {journeys.map((journey: {
              id: string; status: string; started_on: string; target_date: string | null;
              path_name: string; path_description: string | null; mentor_name: string | null;
              check_in_count: number; last_check_in: string | null;
            }) => (
              <article key={journey.id} className="border border-[#e1e3dc] bg-white p-5 sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-2xl sm:text-3xl">{journey.path_name}</h2>
                    {journey.path_description && <p className="mt-2 max-w-2xl whitespace-pre-wrap text-sm leading-7 text-[#6c766e]">{journey.path_description}</p>}
                  </div>
                  <span className="border border-[#dfe4dc] px-3 py-1.5 text-xs font-semibold">{statusLabel(journey.status)}</span>
                </div>
                <div className="mt-5 grid gap-4 border-y border-[#edf0ea] py-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div><p className="text-[10px] uppercase tracking-wider text-[#899188]">{t.started}</p><p className="mt-1 text-sm font-medium">{dateLabel(journey.started_on, locale)}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wider text-[#899188]">{t.target}</p><p className="mt-1 text-sm font-medium">{journey.target_date ? dateLabel(journey.target_date, locale) : t.noTarget}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wider text-[#899188]">{t.mentor}</p><p className="mt-1 text-sm font-medium">{journey.mentor_name || t.noMentor}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wider text-[#899188]">{t.checkins}</p><p className="mt-1 text-sm font-medium">{journey.check_in_count}</p></div>
                </div>
                <div className="mt-4">
                  <p className="text-[10px] uppercase tracking-wider text-[#899188]">{t.latest}</p>
                  <p className="mt-1 text-sm text-[#6c766e]">{journey.last_check_in ? dateLabel(journey.last_check_in, locale) : "—"}</p>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
