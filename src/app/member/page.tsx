import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession, hasPermission } from "@/lib/auth/guards";
import { countMyUnreadNotifications } from "@/modules/communication/infrastructure/repository";
import { listMemberAnnouncements } from "@/modules/communication/infrastructure/announcement-targeting";
import ChurchSchedule from "@/app/components/ChurchSchedule";
import MemberSignOutButton from "@/modules/members/presentation/MemberSignOutButton";
import ThemeToggle from "@/app/ThemeToggle";
import MemberAccountClaim from "@/modules/members/presentation/MemberAccountClaim";
import { getMemberLinkedToUser } from "@/modules/attendance/infrastructure/repository";
import { listEvents } from "@/modules/events/infrastructure/repository";

export const runtime = "nodejs";

export default async function MemberHomePage() {
  const session = await requireSession();
  const userId = session.user.id;
  if (session.user.role === "member") {
    const linkedMember = await getMemberLinkedToUser(userId);
    if (!linkedMember) return <MemberAccountClaim email={session.user.email} verified={Boolean(session.user.emailVerified)} />;
  }
  const [canMember, canAnnouncements, canPrayer, canNotifications, canEvents, canLibrary, canFinance, canServiceRequests, canAttendance, canMinistries, canEventRegistration, canDiscipleship] = await Promise.all([
    hasPermission(userId, "members", ["read_own"]),
    hasPermission(userId, "announcements", ["read"]),
    hasPermission(userId, "prayer_requests", ["create"]),
    hasPermission(userId, "notifications", ["read_own"]),
    hasPermission(userId, "events", ["read"]),
    hasPermission(userId, "sermons", ["read"]),
    hasPermission(userId, "giving", ["read"]),
    hasPermission(userId, "service_requests", ["create"]),
    hasPermission(userId, "attendance", ["read_own"]),
    hasPermission(userId, "ministries", ["read_own"]),
    hasPermission(userId, "events", ["register_own"]),
    hasPermission(userId, "discipleship", ["read_own"]),
  ]);
  if (!canMember && session.user.role === "member") redirect("/login");
  if (![canMember, canAnnouncements, canPrayer, canNotifications, canEvents, canLibrary, canAttendance, canMinistries, canEventRegistration, canDiscipleship].some(Boolean)) redirect("/admin");
  const [announcements, unread, events] = await Promise.all([
    canAnnouncements ? listMemberAnnouncements(userId) : Promise.resolve([]),
    canNotifications ? countMyUnreadNotifications(userId) : Promise.resolve(0),
    canEvents ? listEvents(true) : Promise.resolve([]),
  ]);
  const currentTime = new Date().getTime();
  const nextGathering = events.filter((event: { status: string; starts_at: string | Date }) => event.status === "published" && new Date(event.starts_at).getTime() >= currentTime).sort((a: { starts_at: string | Date }, b: { starts_at: string | Date }) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())[0] ?? null;
  const actions = [
    ...(canMember ? [{ href: "/member/profile", title: "Taarifa zangu", subtitle: "Angalia na sasisha taarifa zako", en: "My profile" }] : []),
    ...(canPrayer ? [{ href: "/member/prayer", title: "Ombi la maombi", subtitle: "Tuma ombi la maombi kwa viongozi", en: "Prayer requests" }] : []),
    ...(canServiceRequests ? [{ href: "/member/requests", title: "Huduma na maombi", subtitle: "Omba ubatizo, cheti, ushauri, ziara na huduma nyingine. Fuatilia majibu.", en: "Service requests" }] : []),
    ...(canAttendance ? [{ href: "/member/attendance", title: "Mahudhurio yangu", subtitle: "Angalia historia ya ibada na mikutano uliyoshiriki.", en: "My attendance" }] : []),
    ...(canMinistries ? [{ href: "/member/ministries", title: "Huduma ninazoshiriki", subtitle: "Angalia huduma ulizopangiwa, ratiba na shughuli zake.", en: "My ministries" }] : []),
    ...(canEventRegistration ? [{ href: "/member/events", title: "Matukio na usajili", subtitle: "Jisajili kwenye matukio yajayo na fuatilia usajili wako.", en: "Events & registrations" }] : []),
    ...(canDiscipleship ? [{ href: "/member/discipleship", title: "Safari yangu ya uanafunzi", subtitle: "Fuatilia safari yako ya ukuaji wa kiroho na malezi.", en: "My discipleship" }] : []),
    ...(canNotifications ? [{ href: "/member/notifications", title: "Arifa zangu", subtitle: unread + " hazijasomwa", en: "Notifications" }] : []),
    ...(canEvents ? [{ href: "/#church-life", title: "Matukio na shughuli", subtitle: "Angalia mikutano na matukio ya kanisa", en: "Church events" }] : []),
    ...(canLibrary ? [{ href: "/#library", title: "Maktaba ya mafundisho", subtitle: "Mahubiri, mafundisho na makala", en: "Learning library" }] : []),
    ...(canFinance ? [{ href: "/admin/finance", title: "Taarifa za fedha", subtitle: "Eneo la fedha kwa walioidhinishwa", en: "Finance workspace" }] : []),
  ];
  return <main className="member-portal-page min-h-screen bg-[var(--fpct-public-page)] px-5 py-8 text-[var(--fpct-public-text)] sm:px-8">
    <div className="mx-auto max-w-6xl">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--fpct-public-border)] pb-6">
        <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[var(--fpct-public-accent)]">FPCT ARARAT CITY CHURCH · SINGIDA</p><h1 className="mt-2 font-serif text-4xl">Karibu, {session.user.name?.split(" ")[0] || "Mshirika"}</h1><p className="mt-2 text-sm text-[var(--fpct-public-muted)]">Eneo lako la ushirika na taarifa za kanisa.</p></div>
        <div className="flex flex-wrap items-center gap-3"><Link href="/" className="rounded-xl border border-[var(--fpct-public-border)] bg-[var(--fpct-public-surface)] px-4 py-2.5 text-sm text-[var(--fpct-public-text)]">Tovuti ya kanisa</Link><Link href="/member/profile" className="member-portal-primary-action rounded-xl bg-[var(--fpct-public-hero)] px-4 py-2.5 text-sm font-semibold text-white">Taarifa zangu</Link><ThemeToggle language="sw" /></div>
      </header>
      <section className="mt-8 grid gap-4 md:grid-cols-3">
        <article className="rounded-2xl bg-[var(--fpct-public-hero)] p-6 text-white md:col-span-2"><p className="text-[10px] uppercase tracking-[.2em] text-[var(--fpct-public-accent-soft)]">MEMBER PORTAL</p><h2 className="mt-3 font-serif text-3xl">Karibu nyumbani.</h2><p className="mt-3 max-w-xl text-sm leading-7 text-white/75">Pata matangazo, fuatilia shughuli za kanisa, tuma maombi na endelea kukua katika Neno la Mungu.</p><Link href="/announcements" className="member-portal-hero-action mt-5 inline-flex rounded-full bg-[var(--fpct-home-button-light-bg)] px-5 py-3 text-xs font-bold text-[var(--fpct-home-button-light-text)]">Angalia ubao wa matangazo</Link></article>
        <article className="rounded-2xl border border-[var(--fpct-public-border)] bg-[var(--fpct-public-surface)] p-6"><p className="text-[10px] uppercase tracking-[.18em] text-[var(--fpct-public-accent)]">ARIFA</p><p className="mt-3 font-serif text-4xl">{unread}</p><p className="mt-1 text-sm text-[var(--fpct-public-muted)]">Arifa ambazo hazijasomwa</p>{canNotifications && <Link href="/member/notifications" className="mt-5 inline-block text-sm font-semibold text-[var(--fpct-public-link)]">Fungua arifa →</Link>}</article>
      </section>
      {canEvents && <section className="mt-8"><div className="mb-4"><p className="text-[10px] uppercase tracking-[.2em] text-[var(--fpct-public-accent)]">IBADA NA MATUKIO</p><h2 className="mt-2 font-serif text-3xl">Tukio linalofuata</h2></div>{nextGathering ? <article className="rounded-2xl border border-[var(--fpct-public-border)] bg-[var(--fpct-public-surface)] p-6"><p className="text-xs font-semibold uppercase tracking-wider text-[var(--fpct-public-accent)]">{new Date(nextGathering.starts_at).toLocaleString("sw-TZ",{weekday:"long",day:"numeric",month:"long",year:"numeric",hour:"numeric",minute:"2-digit",timeZone:"Africa/Dar_es_Salaam"})}</p><h3 className="mt-2 font-serif text-2xl">{nextGathering.title}</h3><p className="mt-2 text-sm text-[var(--fpct-public-muted)]">{nextGathering.location || "Mahali patatangazwa"}</p><Link href="/member/events" className="mt-4 inline-block text-sm font-semibold text-[var(--fpct-public-link)]">Angalia matukio yote</Link></article> : <p className="rounded-2xl border border-[var(--fpct-public-border)] bg-[var(--fpct-public-surface)] p-6 text-sm text-[var(--fpct-public-muted)]">Hakuna tukio lililochapishwa linalofuata kwa sasa.</p>}</section>}
      <section className="mt-10"><div className="mb-5"><p className="text-[10px] uppercase tracking-[.2em] text-[var(--fpct-public-accent)]">HUDUMA ZAKO</p><h2 className="mt-2 font-serif text-3xl">Huduma za mshirika</h2></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{actions.map(action=><Link key={action.href} href={action.href} className="group rounded-2xl border border-[var(--fpct-public-border)] bg-[var(--fpct-public-surface)] p-5 transition hover:-translate-y-0.5 hover:border-[var(--fpct-public-hover-border)]"><h3 className="font-serif text-xl">{action.title}</h3><p className="mt-2 text-sm leading-6 text-[var(--fpct-public-muted)]">{action.subtitle}</p><span className="mt-5 inline-block text-xs font-semibold text-[var(--fpct-public-link)]">Fungua →</span></Link>)}</div></section>
      <section className="mt-10"><div className="mb-5 flex items-end justify-between gap-3"><div><p className="text-[10px] uppercase tracking-[.2em] text-[var(--fpct-public-accent)]">TAARIFA RASMI</p><h2 className="mt-2 font-serif text-3xl">Ubao wa matangazo</h2></div><Link href="/announcements" className="text-sm font-semibold text-[var(--fpct-public-link)]">Matangazo yote →</Link></div>
        {announcements.length ? <div className="divide-y divide-[var(--fpct-public-soft-border)] rounded-2xl border border-[var(--fpct-public-border)] bg-[var(--fpct-public-surface)] px-5">{announcements.slice(0,5).map((item: {id:string;title:string;title_sw?:string|null;body:string;body_sw?:string|null;publish_at:string|null;created_at:string})=><article key={item.id} className="py-5"><p className="text-[10px] uppercase tracking-wider text-[var(--fpct-public-accent)]">{new Date(item.publish_at || item.created_at).toLocaleDateString("sw-TZ",{day:"numeric",month:"long",year:"numeric"})}</p><h3 className="mt-2 font-serif text-2xl">{item.title_sw || item.title}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-[var(--fpct-public-muted)]">{item.body_sw || item.body}</p></article>)}</div> : <p className="rounded-2xl border border-[var(--fpct-public-border)] bg-[var(--fpct-public-surface)] p-6 text-sm text-[var(--fpct-public-muted)]">Hakuna tangazo jipya kwa sasa.</p>}
      </section>
      <div className="mt-10"><ChurchSchedule language="sw" /></div>
      <footer className="mt-8 flex flex-wrap justify-between gap-3 border-t border-[var(--fpct-public-border)] pt-5 text-xs text-[var(--fpct-public-muted)]"><span>Reach. Transform. Empower.</span><span>Ushirika · Ukuaji · Huduma</span><MemberSignOutButton /></footer>
    </div>
  </main>;
}
