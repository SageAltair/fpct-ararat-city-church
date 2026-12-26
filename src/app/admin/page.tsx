import { requirePermission, hasPermission } from "@/lib/auth/guards";
import { listMembers } from "@/modules/members/infrastructure/repository";
import { listMinistries } from "@/modules/ministries/infrastructure/repository";
import { getAttendanceReport, listDashboardAttendanceQueue } from "@/modules/attendance/infrastructure/repository";
import { getVisitorDashboardReport, listVisitors } from "@/modules/visitors/infrastructure/repository";
import { listPastoralCaseQueue } from "@/modules/care/infrastructure/repository";
import { listDashboardServiceRequestQueue } from "@/modules/service-requests/infrastructure/repository";
import { getFinanceReport, getFinanceDashboardQueue } from "@/modules/finance/infrastructure/repository";
import { getLeadershipMinistrySnapshot } from "@/modules/reports/infrastructure/ministry-reports";
import { getEngagementAnalytics } from "@/modules/website/infrastructure/engagement-analytics";
import { getAutomationHistory } from "@/modules/website/infrastructure/automation-runs";
import { listSermons } from "@/modules/sermons/infrastructure/repository";
import DashboardClient from "./DashboardClient";

function localDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const get = (key: string) => parts.find(part => part.type === key)?.value ?? "";
  return { year: get("year"), month: get("month"), day: get("day") };
}
const safeLoad = async <T,>(loader: () => Promise<T>): Promise<T | null> => {
  try { return await loader(); } catch (error) { console.error("Dashboard data source unavailable:", error); return null; }
};

export default async function AdminHomePage() {
  const session = await requirePermission("dashboard", ["read"]);
  const userId = session.user.id;
  const role = String(session.user.role ?? "");
  const canViewLeadership = ["super_admin", "pastor", "church_admin"].includes(role);
  const canManageWebsite = ["super_admin", "church_admin"].includes(role);
  const financeOfficerView = role === "finance_officer";
  const mediaEditorView = role === "media_editor";
  const canReadSermons = await hasPermission(userId, "sermons", ["read"]);
  const [canMembers, canMinistries, canAttendance, canVisitors, canGiving, canExpenses, canReports, canImportMembers, canImportGiving, canImportExpenses, canAutomation, canPastoralCare, canServiceRequests] = await Promise.all([
    hasPermission(userId, "members", ["read"]), hasPermission(userId, "ministries", ["read"]),
    hasPermission(userId, "attendance", ["read"]), hasPermission(userId, "visitors", ["read"]),
    hasPermission(userId, "giving", ["read"]), hasPermission(userId, "expenses", ["read"]),
    hasPermission(userId, "reports", ["read"]),
    hasPermission(userId, "members", ["create"]), hasPermission(userId, "giving", ["record"]), hasPermission(userId, "expenses", ["create"]), hasPermission(userId, "settings", ["read"]), hasPermission(userId, "pastoral_care", ["read"]), hasPermission(userId, "service_requests", ["read"]),
  ]);
  const now = new Date();
  const date = localDateParts(now);
  const today = `${date.year}-${date.month}-${date.day}`;
  const monthStart = `${date.year}-${date.month}-01`;
  const [members, ministries, attendance, visitors, dueVisitors, finance, financeQueue, leadership, engagement, pastoralQueue, requestQueue, attendanceQueue, automationHistory, editorialRows] = await Promise.all([
    canMembers ? safeLoad(() => listMembers()) : Promise.resolve(null),
    canMinistries ? safeLoad(() => listMinistries("", role === "ministry_leader" ? userId : undefined)) : Promise.resolve(null),
    canAttendance ? safeLoad(() => getAttendanceReport()) : Promise.resolve(null),
    canVisitors ? safeLoad(() => getVisitorDashboardReport()) : Promise.resolve(null),
    canVisitors ? safeLoad(() => listVisitors("", "all", "due")) : Promise.resolve(null),
    canGiving && canExpenses ? safeLoad(() => getFinanceReport(monthStart, today)) : Promise.resolve(null),
    financeOfficerView && canExpenses ? safeLoad(() => getFinanceDashboardQueue(userId)) : Promise.resolve(null),
    canViewLeadership && canReports ? safeLoad(() => getLeadershipMinistrySnapshot(today)) : Promise.resolve(null),
    canManageWebsite ? safeLoad(() => getEngagementAnalytics(30)) : Promise.resolve(null),
    canPastoralCare ? safeLoad(() => listPastoralCaseQueue(5)) : Promise.resolve(null),
    canServiceRequests ? safeLoad(() => listDashboardServiceRequestQueue(5)) : Promise.resolve(null),
    canAttendance ? safeLoad(() => listDashboardAttendanceQueue(5)) : Promise.resolve(null),
    canManageWebsite && canAutomation ? safeLoad(() => getAutomationHistory()) : Promise.resolve(null),
    mediaEditorView && canReadSermons ? safeLoad(() => listSermons()) : Promise.resolve(null),
  ]);
  const memberRows = members ?? [];
  const ministryRows = ministries ?? [];
  const activeMembers = memberRows.filter(member => member.membership_status === "active").length;
  const activeMinistries = ministryRows.filter(ministry => ministry.status === "active");
  const financeTotals = finance?.totals?.[0];
  const quickLinks = [
    ...(canMembers ? [{ label: "Register a member", href: "/admin/members/new", description: "Add someone to the church directory" }] : []),
    ...(canImportMembers ? [{ label: "Import members", href: "/admin/members/import", description: "Add up to 500 members from a CSV file" }] : []),
    ...(canVisitors ? [{ label: "Register a visitor", href: "/admin/visitors/new", description: "Capture a guest and plan follow-up" }] : []),
    ...(canMinistries ? [{ label: "Manage ministries", href: "/admin/ministries", description: "Organize teams and ministry leaders" }] : []),
    ...(canAttendance ? [{ label: "Record attendance", href: "/admin/attendance/new", description: "Open a service attendance register" }] : []),
    ...(canGiving || canExpenses ? [{ label: "Stewardship", href: "/admin/finance", description: "Review giving and church expenses" }] : []),
    ...(canImportGiving ? [{ label: "Import giving", href: "/admin/finance/import-giving", description: "Import historical contributions from CSV" }] : []),
    ...(canImportExpenses ? [{ label: "Import expenses", href: "/admin/finance/import-expenses", description: "Import historical expenses from CSV" }] : []),
    ...(canReports ? [{ label: "Church reports", href: "/admin/reports", description: "Explore growth, attendance and ministry insights" }] : []),
    ...(canManageWebsite ? [{ label: "Website engagement", href: "/admin/analytics", description: "Track visitors, page views, clicks and downloads" }] : []),
    ...(canAutomation ? [{ label: "Automations", href: "/admin/automation", description: "View scheduled reminders and background tasks" }] : []),
  ];
  return <DashboardClient
    date={now.toISOString()}
    membersCount={members ? memberRows.length : canMembers ? null : null}
    activeMembers={activeMembers}
    inactiveMembers={memberRows.length - activeMembers}
    recentMembers={memberRows.slice(0, 6)}
    ministryLeaderView={role === "ministry_leader"}
    ministriesCount={ministries ? ministryRows.length : canMinistries ? null : null}
    activeMinistriesCount={activeMinistries.length}
    activeMinistries={activeMinistries.slice(0, 5)}
    totalMinistries={ministryRows.length}
    attendance={attendance ? { checkins: attendance.totals.checkins, sessions: attendance.totals.sessions, uniqueMembers: attendance.totals.unique_members, guests: attendance.totals.unique_visitors + attendance.totals.guest_checkins } : null}
    visitors={visitors ? { total: visitors.summary.total, newVisitors: visitors.summary.new_visitors, followUpsDue: visitors.summary.follow_ups_due, recent: visitors.recent.slice(0, 3), due: dueVisitors ? dueVisitors.slice(0, 5).map(visitor => ({ id: visitor.id, first_name: visitor.first_name, last_name: visitor.last_name, next_follow_up_at: visitor.next_follow_up_at, status: visitor.status, consent_to_contact: visitor.consent_to_contact })) : null } : null}
    financeOfficerView={financeOfficerView}
    financeQueue={financeQueue}
    finance={finance ? { giving: Number(financeTotals?.net_giving ?? 0), expenses: (finance.byExpense ?? []).reduce((sum, row) => sum + Number(row.amount), 0) } : null}
    quickLinks={quickLinks}
    leadership={leadership}
    pastoralQueue={pastoralQueue ? { total: pastoralQueue.total, items: pastoralQueue.items } : null}
    requestQueue={requestQueue ? { total: requestQueue.total, items: requestQueue.items } : null}
    attendanceQueue={attendanceQueue}
    engagement={engagement ? { visitors: Number(engagement.summary.visitors), views: Number(engagement.summary.page_views), clicks: Number(engagement.summary.clicks), resource_views:Number(engagement.summary.resource_views), downloads: Number(engagement.summary.downloads) } : null}
    editorialQueue={mediaEditorView && canReadSermons ? (editorialRows === null ? null : { drafts: editorialRows.filter(item => item.status === "draft").length, published: editorialRows.filter(item => item.status === "published").length, recentDrafts: editorialRows.filter(item => item.status === "draft").slice(0, 5).map(item => ({ id: String(item.id), title: String(item.title), contentType: String(item.content_type ?? "sermon"), updatedAt: String(item.updated_at ?? item.created_at) })) }) : undefined}
    systemOperations={canManageWebsite && canAutomation ? (automationHistory === null ? null : { jobs: ["analytics_retention_daily", "visitor_follow_up_daily", "monthly_church_reports", "event_waitlist_hourly"].map(key => { const run = automationHistory.find(item => String(item.automation_key) === key); const rawStatus = String(run?.status ?? "not_run"); const status: "succeeded" | "partial" | "failed" | "running" | "not_run" = rawStatus === "succeeded" || rawStatus === "partial" || rawStatus === "failed" || rawStatus === "running" ? rawStatus : "not_run"; return { key, status, startedAt: run?.started_at ? String(run.started_at) : null }; }) }) : undefined}
    permissions={{ members: canMembers, ministries: canMinistries, attendance: canAttendance, visitors: canVisitors, finance: canGiving && canExpenses, financeApprovals: financeOfficerView && canExpenses, leadership: canViewLeadership && canReports, analytics: canManageWebsite, pastoralCare: canPastoralCare, serviceRequests: canServiceRequests }}
  />;
}
