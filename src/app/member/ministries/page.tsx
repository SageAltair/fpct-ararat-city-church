import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession, hasPermission } from "@/lib/auth/guards";
import { getMemberLinkedToUser } from "@/modules/attendance/infrastructure/repository";
import { getMyMinistries } from "@/modules/ministries/infrastructure/repository";

export const runtime = "nodejs";

type Activity = {
  id: string;
  title: string;
  activity_type: string;
  activity_date: string;
  location: string | null;
  status: string;
};

const typeNames: Record<string, { sw: string; en: string }> = {
  worship: { sw: "Ibada", en: "Worship" },
  discipleship: { sw: "Uanafunzi", en: "Discipleship" },
  outreach: { sw: "Uinjilisti", en: "Outreach" },
  care: { sw: "Huduma ya malezi", en: "Care" },
  operations: { sw: "Uendeshaji", en: "Operations" },
  youth: { sw: "Vijana", en: "Youth" },
  children: { sw: "Watoto", en: "Children" },
  general: { sw: "Huduma ya jumla", en: "General ministry" },
};

function dateLabel(value: string, locale: "sw-TZ" | "en-TZ") {
  return new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString(locale, {
    day: "numeric", month: "long", year: "numeric",
  });
}

export default async function MemberMinistriesPage() {
  const session = await requireSession();
  if (!(await hasPermission(session.user.id, "ministries", ["read_own"]))) redirect("/member");

  const [member, ministries] = await Promise.all([
    getMemberLinkedToUser(session.user.id),
    getMyMinistries(session.user.id),
  ]);
  if (!member) redirect("/member/profile");
  const english = member.preferred_locale === "en";
  const locale = english ? "en-TZ" : "sw-TZ";
  const t = english
    ? {
        back: "Back to member dashboard", eyebrow: "SERVING TOGETHER", title: "My ministries",
        intro: "See the ministries you are part of, your role, gathering details and recent activities.",
        count: "Active ministry teams", participation: "Recorded participations", activities: "Activities",
        role: "Your role", since: "Serving since", schedule: "Gathering schedule",
        recent: "Recent activities", emptyTitle: "You are not assigned to a ministry yet",
        empty: "When a church leader adds you to an active ministry, its details and activities will appear here.",
        noSchedule: "No gathering schedule has been added yet.", noActivities: "No activities have been posted yet.",
        member: "Member", leader: "Leader", assistant: "Assistant leader",
      }
    : {
        back: "Rudi kwenye dashibodi", eyebrow: "KUTUMIKIA PAMOJA", title: "Huduma zangu",
        intro: "Angalia huduma unazoshiriki, nafasi yako, ratiba za mikutano na shughuli za hivi karibuni.",
        count: "Huduma ninazoshiriki", participation: "Ushiriki uliorekodiwa", activities: "Shughuli",
        role: "Nafasi yako", since: "Umeanza kuhudumu", schedule: "Ratiba ya mikutano",
        recent: "Shughuli za hivi karibuni", emptyTitle: "Bado hujapangiwa huduma",
        empty: "Kiongozi wa kanisa akikupangia katika huduma inayofanya kazi, taarifa na shughuli zake zitaonekana hapa.",
        noSchedule: "Bado hakuna ratiba ya mikutano iliyowekwa.", noActivities: "Bado hakuna shughuli zilizowekwa.",
        member: "Mshiriki", leader: "Kiongozi", assistant: "Kiongozi msaidizi",
      };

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

        <section className="mt-7 grid gap-3 sm:grid-cols-2">
          <article className="border border-[#e1e3dc] bg-white p-5">
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#858d83]">{t.count}</p>
            <p className="mt-2 font-serif text-4xl">{ministries.length}</p>
          </article>
          <article className="border border-[#e1e3dc] bg-white p-5">
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#858d83]">{t.participation}</p>
            <p className="mt-2 font-serif text-4xl">{ministries.reduce((sum, ministry) => sum + Number(ministry.participation_count || 0), 0)}</p>
          </article>
        </section>

        {ministries.length === 0 ? (
          <section className="mt-8 border border-[#e1e3dc] bg-white px-6 py-16 text-center">
            <h2 className="font-serif text-2xl">{t.emptyTitle}</h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-[#778078]">{t.empty}</p>
          </section>
        ) : (
          <section className="mt-8 space-y-4">
            {ministries.map((ministry) => {
              const role = ministry.assignment_role === "leader" ? t.leader : ministry.assignment_role === "assistant_leader" ? t.assistant : t.member;
              const activities = (Array.isArray(ministry.recent_activities) ? ministry.recent_activities : []) as Activity[];
              return (
                <article key={ministry.id} className="border border-[#e1e3dc] bg-white p-5 sm:p-7">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#a18450]">{typeNames[ministry.ministry_type]?.[english ? "en" : "sw"] ?? ministry.ministry_type}</p>
                      <h2 className="mt-2 font-serif text-2xl sm:text-3xl">{ministry.name}</h2>
                      {ministry.description && <p className="mt-2 max-w-2xl whitespace-pre-wrap text-sm leading-7 text-[#6c766e]">{ministry.description}</p>}
                    </div>
                    <span className="border border-[#dfe4dc] px-3 py-1.5 text-xs font-semibold">{role}</span>
                  </div>
                  <div className="mt-5 grid gap-3 border-y border-[#edf0ea] py-4 sm:grid-cols-3">
                    <div><p className="text-[10px] uppercase tracking-wider text-[#899188]">{t.since}</p><p className="mt-1 text-sm font-medium">{ministry.start_date ? dateLabel(ministry.start_date, locale) : "—"}</p></div>
                    <div><p className="text-[10px] uppercase tracking-wider text-[#899188]">{t.participation}</p><p className="mt-1 text-sm font-medium">{ministry.participation_count}</p></div>
                    <div><p className="text-[10px] uppercase tracking-wider text-[#899188]">{t.activities}</p><p className="mt-1 text-sm font-medium">{ministry.activity_count}</p></div>
                  </div>
                  <div className="mt-4">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#a18450]">{t.schedule}</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#6c766e]">{ministry.meeting_schedule || t.noSchedule}</p>
                  </div>
                  <div className="mt-5">
                    <h3 className="font-serif text-xl">{t.recent}</h3>
                    {activities.length ? (
                      <div className="mt-3 divide-y divide-[#edf0ea] border-t border-[#edf0ea]">
                        {activities.map((activity) => (
                          <div key={activity.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                            <div>
                              <p className="text-sm font-semibold">{activity.title}</p>
                              {activity.location && <p className="mt-1 text-xs text-[#7b847c]">{activity.location}</p>}
                            </div>
                            <p className="text-xs text-[#7b847c]">{dateLabel(activity.activity_date, locale)}</p>
                          </div>
                        ))}
                      </div>
                    ) : <p className="mt-2 text-sm text-[#7b847c]">{t.noActivities}</p>}
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
}
