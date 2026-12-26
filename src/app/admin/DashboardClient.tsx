"use client";

import Link from "next/link";
import {
  CalendarCheck, Church, ClipboardList, HeartHandshake,
  Plus, UserRoundPlus, Users, Wallet, Clock3, CheckCircle2, AlertCircle,
} from "lucide-react";
import { useAdminLanguage } from "./AdminLanguage";

type Member = { id: string; first_name: string; last_name: string; email: string | null; phone_number: string | null; member_number: string; membership_status: string; membership_date: string | null };
type Ministry = { id: string; name: string; leader_name: string | null; member_count: number; activity_count: number };
type QuickLink = { label: string; href: string; description: string };
type Props = {
  date: string;
  membersCount: number | null; activeMembers: number; inactiveMembers: number; recentMembers: Member[];
  ministryLeaderView: boolean;
  ministriesCount: number | null; activeMinistriesCount: number; activeMinistries: Ministry[]; totalMinistries: number;
  attendance: { checkins: number; sessions: number; uniqueMembers: number; guests: number } | null;
  visitors: { total: number; newVisitors: number; followUpsDue: number; recent: { id: string; first_name: string; last_name: string; visit_date: string; status: string }[]; due: { id: string; first_name: string; last_name: string; next_follow_up_at: string | null; status: string; consent_to_contact: boolean }[] | null } | null;
  pastoralQueue: { total: number; items: { id: string; case_number: string; case_type: string; priority: string; status: string; due_date: string | null }[] } | null;
  requestQueue: { total: number; items: { id: string; request_number: string; request_type: string; status: string; submitted_date: string }[] } | null;
  attendanceQueue: { id: string; session_number: string; title: string; session_type: string; session_date: string; start_time: string | null; status: string; attendance_count: number }[] | null;
  financeOfficerView: boolean;
  financeQueue: { pending_approval: number; ready_to_pay: number } | null;
  finance: { giving: number; expenses: number } | null;
  quickLinks: QuickLink[];
  engagement: { visitors:number; views:number; clicks:number; resource_views:number; downloads:number } | null;
  editorialQueue?: { drafts: number; published: number; recentDrafts: { id: string; title: string; contentType: string; updatedAt: string }[] } | null;
  systemOperations?: { jobs: { key: string; status: "succeeded" | "partial" | "failed" | "running" | "not_run"; startedAt: string | null }[] } | null;
  leadership: { period: string; submitted: number; approved: number; supportRequested: number; declining: number; ministries: { id:string; name:string; recent_activities:number; previous_activities:number; recent_checkins:number; previous_checkins:number; report_status:string; support_requested:boolean; goal_attainment:number|null; participation_change:number|null }[] } | null;
  permissions: { members: boolean; ministries: boolean; attendance: boolean; visitors: boolean; finance: boolean; financeApprovals: boolean; leadership: boolean; analytics:boolean; pastoralCare:boolean; serviceRequests:boolean };
};

const number = (value: number, language: "sw" | "en") => new Intl.NumberFormat(language === "sw" ? "sw-TZ" : "en-TZ").format(value);

function SectionHeading({ eyebrow, title, href, action }: { eyebrow?: string; title: string; href?: string; action?: string }) {
  return <div className="today-section-heading">
    <div>{eyebrow && <span className="today-eyebrow">{eyebrow}</span>}<h2>{title}</h2></div>
    {href && action && <Link href={href}>{action}</Link>}
  </div>;
}

export default function DashboardClient(props: Props) {
  const { language, t } = useAdminLanguage();
  const locale = language === "sw" ? "sw-TZ" : "en-TZ";
  const date = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Dar_es_Salaam" }).format(new Date(props.date));
  const shortDate = (value: string | null) => {
    if (!value) return t("Haijapangwa", "Not scheduled");
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "Africa/Dar_es_Salaam" }).format(parsed);
  };
  const statusText = (status: string) => ({
    new: t("Mpya", "New"), pending: t("Inasubiri", "Pending"), contacted: t("Amewasiliana", "Contacted"),
    follow_up: t("Ufuatiliaji", "Follow-up"), followup: t("Ufuatiliaji", "Follow-up"),
    converted: t("Amekuwa mshirika", "Converted"), member: t("Mshirika", "Member"),
    inactive: t("Hafanyi kazi", "Inactive"), completed: t("Imekamilika", "Completed"),
    submitted: t("Imewasilishwa", "Submitted"), draft: t("Rasimu", "Draft"),
    approved: t("Imeidhinishwa", "Approved"), needs_revision: t("Marekebisho yanahitajika", "Needs revision"),
    succeeded: t("Imefanikiwa", "Succeeded"), partial: t("Sehemu", "Partial"),
    failed: t("Imeshindwa", "Failed"), running: t("Inaendelea", "Running"), not_run: t("Haijaendeshwa", "Not run"),
  }[status] ?? status.replace(/_/g, " "));
  const taskCount =
    (props.permissions.visitors && props.visitors ? props.visitors.followUpsDue : 0) +
    (props.permissions.serviceRequests && props.requestQueue ? props.requestQueue.total : 0) +
    (props.permissions.pastoralCare && props.pastoralQueue ? props.pastoralQueue.total : 0);
  const queuesUnavailable = (props.permissions.visitors && (!props.visitors || props.visitors.due === null)) || (props.permissions.serviceRequests && props.requestQueue === null) || (props.permissions.pastoralCare && props.pastoralQueue === null);
  const metrics = [
    ...(props.permissions.members ? [{ label: t("Washirika", "Members"), value: props.membersCount === null ? "â€”" : number(props.membersCount, language), detail: t(`${number(props.activeMembers, language)} hai`, `${number(props.activeMembers, language)} active`), icon: Users }] : []),
    ...(props.permissions.ministries ? [{ label: t("Huduma hai", "Active ministries"), value: props.ministriesCount === null ? "â€”" : number(props.activeMinistriesCount, language), detail: t(`Kati ya ${number(props.totalMinistries, language)} timu`, `Of ${number(props.totalMinistries, language)} teams`), icon: Church }] : []),
    ...(props.permissions.attendance ? [{ label: t("Mahudhurio", "Attendance"), value: props.attendance ? number(props.attendance.checkins, language) : "â€”", detail: t("Siku 90 zilizopita", "Last 90 days"), icon: CalendarCheck }] : []),
    ...(props.permissions.visitors ? [{ label: t("Wageni mwezi huu", "Visitors this month"), value: props.visitors ? number(props.visitors.newVisitors, language) : "â€”", detail: props.visitors ? t(`${number(props.visitors.followUpsDue, language)} wanahitaji ufuatiliaji`, `${number(props.visitors.followUpsDue, language)} follow-ups due`) : t("Taarifa hazipatikani", "Data unavailable"), icon: UserRoundPlus }] : []),
  ];
  const quickActions = props.quickLinks.slice(0, 4);
  const quickActionIcons = [UserRoundPlus, UserRoundPlus, Church, CalendarCheck];

  return <main className="wm-dashboard-page today-page">
    <header className="today-header">
      <div className="today-heading-copy">
        <span className="today-eyebrow">{t("FPCT ARARAT CITY CHURCH", "FPCT ARARAT CITY CHURCH")}</span>
        <h1>{t("Habari za leo", "Good day")}</h1>
        <p>{t("Huu hapa muhtasari wa mambo muhimu yanayoendelea kanisani.", "Here is your clear view of what needs attention across the church.")}</p>
      </div>
      <div className="today-date"><CalendarCheck size={16}/><span>{date}</span></div>
    </header>

    <section className="today-metrics" aria-label={t("Muhtasari wa kanisa", "Church overview")}>
      {metrics.map((metric) => {
        const Icon = metric.icon;
        return <article className="today-metric" key={metric.label}>
          <span className="today-metric-icon"><Icon size={18} strokeWidth={1.7}/></span>
          <span className="today-metric-label">{metric.label}</span>
          <strong>{metric.value}</strong>
          <small>{metric.detail}</small>
        </article>;
      })}
    </section>

    <section className="today-main-grid">
      <div className="today-focus">
        <div className="today-focus-top">
          <div><span className="today-eyebrow">{t("KIPAUMBELE CHA LEO", "TODAY'S PRIORITIES")}</span><h2>{t("Yanayohitaji umakini", "Needs your attention")}</h2><p>{t("Kazi chache muhimu, zikiwa zimepangwa wazi.", "A short, organised list of the work that matters.")}</p></div>
          <span className={taskCount > 0 ? "today-task-count is-active" : "today-task-count"}>{number(taskCount, language)} {t("kazi", "tasks")}</span>
        </div>
        <div className="today-task-list">
          {props.permissions.visitors && props.visitors && <Link className="today-task" href="/admin/visitors?followUp=due">
            <span className="today-task-symbol"><HeartHandshake size={18}/></span><span className="today-task-copy"><strong>{t("Wageni wanaohitaji ufuatiliaji", "Visitor follow-ups")}</strong><small>{props.visitors.due === null ? t("Foleni haipatikani kwa sasa", "Queue temporarily unavailable") : props.visitors.due.length ? props.visitors.due.slice(0, 2).map(v => `${v.first_name} ${v.last_name}`).join(" Â· ") : t("Hakuna ufuatiliaji unaosubiri", "No follow-ups are due")}</small></span><span className="today-task-number">{number(props.visitors.followUpsDue, language)}</span>
          </Link>}
          {props.permissions.serviceRequests && <Link className="today-task" href="/admin/requests">
            <span className="today-task-symbol"><ClipboardList size={18}/></span><span className="today-task-copy"><strong>{t("Maombi ya washirika", "Member requests")}</strong><small>{props.requestQueue === null ? t("Foleni haipatikani kwa sasa", "Queue temporarily unavailable") : props.requestQueue.total ? props.requestQueue.items.slice(0, 2).map(v => v.request_number).join(" Â· ") : t("Hakuna maombi yanayosubiri", "No requests are waiting")}</small></span><span className="today-task-number">{props.requestQueue ? number(props.requestQueue.total, language) : "â€”"}</span>
          </Link>}
          {props.permissions.pastoralCare && <Link className="today-task" href="/admin/care">
            <span className="today-task-symbol"><HeartHandshake size={18}/></span><span className="today-task-copy"><strong>{t("Kesi za kichungaji", "Pastoral care cases")}</strong><small>{props.pastoralQueue === null ? t("Foleni haipatikani kwa sasa", "Queue temporarily unavailable") : props.pastoralQueue.items.length ? props.pastoralQueue.items.slice(0, 2).map(v => v.case_number).join(" Â· ") : t("Hakuna kesi zilizo wazi", "No open cases")}</small></span><span className="today-task-number">{props.pastoralQueue ? number(props.pastoralQueue.total, language) : "â€”"}</span>
          </Link>}
          {props.financeOfficerView && props.permissions.financeApprovals && <Link className="today-task" href="/admin/finance">
            <span className="today-task-symbol"><Wallet size={18}/></span><span className="today-task-copy"><strong>{t("Maamuzi ya fedha", "Finance approvals")}</strong><small>{t("Matumizi yanayosubiri idhini au malipo", "Expenses awaiting approval or payment")}</small></span><span className="today-task-number">{props.financeQueue ? number(props.financeQueue.pending_approval + props.financeQueue.ready_to_pay, language) : "â€”"}</span>
          </Link>}
          {queuesUnavailable && taskCount === 0 && <div className="today-clear-state"><AlertCircle size={21}/><span><strong>{t("Baadhi ya foleni hazijapakia", "Some queues could not be loaded")}</strong><small>{t("Kagua tena baada ya muda mfupi.", "Please check again shortly.")}</small></span></div>}
          {taskCount === 0 && !props.financeOfficerView && !queuesUnavailable && <div className="today-clear-state"><CheckCircle2 size={21}/><span><strong>{t("Uko vizuri kwa sasa", "You're all caught up")}</strong><small>{t("Hakuna kazi za dharura zinazosubiri hatua.", "There are no priority items waiting for action.")}</small></span></div>}
        </div>
        <div className="today-focus-footer"><span><Clock3 size={14}/>{t("Taarifa za kazi zinazoendelea", "Live operational queues")}</span><Link href="/admin/requests">{t("Kagua shughuli", "Review activity")}</Link></div>
      </div>

      <aside className="today-actions">
        <div className="today-actions-heading"><span className="today-eyebrow">{t("ANZA HAPA", "GET STARTED")}</span><h2>{t("Vitendo vya haraka", "Quick actions")}</h2><p>{t("Njia fupi za kazi za kila siku.", "Shortcuts to common tasks.")}</p></div>
        <div className="today-action-list">
          {quickActions.map((item, index) => {
            const Icon = quickActionIcons[index] ?? Plus;
            return <Link href={item.href} key={item.href} className="today-action"><span><Icon size={17}/></span><strong>{t(({ "Register a member": "Sajili mshirika", "Register a visitor": "Sajili mgeni", "Manage ministries": "Simamia huduma", "Record attendance": "Rekodi mahudhurio" } as Record<string, string>)[item.label] ?? item.label, item.label)}</strong><Plus size={15}/></Link>;
          })}
        </div>
      </aside>
    </section>

    <section className="today-lower-grid">
      {props.permissions.members && <article className="today-card">
        <SectionHeading eyebrow={t("WATU", "PEOPLE")} title={t("Ushirika", "Membership")} href="/admin/members" action={t("Orodha ya washirika", "Member directory")}/>
        {props.membersCount === null ? <p className="today-muted">{t("Taarifa hazipatikani kwa sasa.", "Membership data is unavailable.")}</p> : <div className="today-overview-number"><strong>{number(props.membersCount, language)}</strong><span>{t("rekodi zote", "total records")}</span><div className="today-inline-stats"><span><b>{number(props.activeMembers, language)}</b>{t("Hai", "Active")}</span><span><b>{number(props.inactiveMembers, language)}</b>{t("Nyingine", "Other")}</span></div></div>}
        {props.recentMembers.length > 0 && <div className="today-compact-list">{props.recentMembers.slice(0, 3).map(member => <Link href={`/admin/members/${member.id}`} key={member.id}><span className="today-initial">{member.first_name.slice(0,1)}{member.last_name.slice(0,1)}</span><span><strong>{member.first_name} {member.last_name}</strong><small>{member.member_number}</small></span><small>{member.membership_status === "active" ? t("Hai", "Active") : t("Si hai", "Inactive")}</small></Link>)}</div>}
      </article>}

      {props.permissions.ministries && <article className="today-card">
        <SectionHeading eyebrow={t("HUDUMA", "MINISTRY")} title={props.ministryLeaderView ? t("Huduma ninazosimamia", "My ministries") : t("Timu za huduma", "Ministry teams")} href="/admin/ministries" action={t("Tazama zote", "View all")}/>
        <div className="today-overview-number"><strong>{props.ministriesCount === null ? "â€”" : number(props.activeMinistriesCount, language)}</strong><span>{t("huduma hai", "active ministries")}</span></div>
        <div className="today-compact-list">{props.activeMinistries.slice(0, 3).map(ministry => <div key={ministry.id}><span className="today-initial"><HeartHandshake size={15}/></span><span><strong>{ministry.name}</strong><small>{ministry.leader_name || t("Kiongozi hajapangwa", "No leader assigned")}</small></span><small>{number(ministry.member_count, language)} {t("watu", "people")}</small></div>)}</div>
        {props.ministriesCount === null && <p className="today-muted">{t("Taarifa za huduma hazipatikani.", "Ministry data is unavailable.")}</p>}
      </article>}

      {props.permissions.attendance && <article className="today-card">
        <SectionHeading eyebrow={t("MIKUTANO", "GATHERINGS")} title={t("Mahudhurio", "Attendance")} href="/admin/attendance/reports" action={t("Ripoti", "Reports")}/>
        {props.attendance ? <><div className="today-overview-number"><strong>{number(props.attendance.checkins, language)}</strong><span>{t("mahudhurio siku 90 zilizopita", "check-ins in the last 90 days")}</span></div><div className="today-inline-stats"><span><b>{number(props.attendance.uniqueMembers, language)}</b>{t("Washirika", "Members")}</span><span><b>{number(props.attendance.guests, language)}</b>{t("Wageni", "Guests")}</span></div></> : <p className="today-muted">{t("Taarifa za mahudhurio hazipatikani.", "Attendance data is unavailable.")}</p>}
        {props.attendanceQueue?.slice(0, 2).map(session => <div className="today-session" key={session.id}><span><strong>{session.title}</strong><small>{shortDate(session.session_date)} Â· {session.start_time?.slice(0,5) ?? t("Muda haujawekwa", "Time not set")}</small></span><b>{number(session.attendance_count, language)}</b></div>)}
      </article>}

      {props.permissions.visitors && <article className="today-card">
        <SectionHeading eyebrow={t("KARIBU", "WELCOME")} title={t("Wageni", "Visitors")} href="/admin/visitors" action={t("Orodha", "Directory")}/>
        {props.visitors ? <><div className="today-overview-number"><strong>{number(props.visitors.total, language)}</strong><span>{t("rekodi hai", "active records")}</span></div><div className="today-inline-stats"><span><b>{number(props.visitors.newVisitors, language)}</b>{t("Wapya mwezi huu", "New this month")}</span><span><b>{number(props.visitors.followUpsDue, language)}</b>{t("Ufuatiliaji", "Follow-ups")}</span></div></> : <p className="today-muted">{t("Taarifa za wageni hazipatikani.", "Visitor data is unavailable.")}</p>}
        {props.visitors?.recent.slice(0,2).map(visitor => <div className="today-session" key={visitor.id}><span><strong>{visitor.first_name} {visitor.last_name}</strong><small>{shortDate(visitor.visit_date)} Â· {statusText(visitor.status)}</small></span></div>)}
      </article>}
    </section>

    <footer className="today-footer"><span>FPCT Ararat City Church</span><span>Singida, Tanzania</span></footer>
  </main>;
}
