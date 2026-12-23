import { requirePermission, hasPermission } from "@/lib/auth/guards";
import { listMembers } from "@/modules/members/infrastructure/repository";
import { listMinistries } from "@/modules/ministries/infrastructure/repository";
import { getAttendanceReport } from "@/modules/attendance/infrastructure/repository";
import { getVisitorDashboardReport } from "@/modules/visitors/infrastructure/repository";
import { getFinanceReport } from "@/modules/finance/infrastructure/repository";
import { getLeadershipMinistrySnapshot } from "@/modules/reports/infrastructure/ministry-reports";
import { getEngagementAnalytics } from "@/modules/website/infrastructure/engagement-analytics";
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
  const canViewLeadership = ["super_admin", "pastor", "church_admin"].includes(String(session.user.role ?? ""));
  const [canMembers, canMinistries, canAttendance, canVisitors, canGiving, canExpenses, canReports, canImportMembers, canImportGiving, canImportExpenses, canAutomation] = await Promise.all([
    hasPermission(userId, "members", ["read"]), hasPermission(userId, "ministries", ["read"]),
    hasPermission(userId, "attendance", ["read"]), hasPermission(userId, "visitors", ["read"]),
    hasPermission(userId, "giving", ["read"]), hasPermission(userId, "expenses", ["read"]),
    hasPermission(userId, "reports", ["read"]),
    hasPermission(userId, "members", ["create"]), hasPermission(userId, "giving", ["record"]), hasPermission(userId, "expenses", ["create"]), hasPermission(userId, "settings", ["read"]),
  ]);
  const now = new Date();
  const date = localDateParts(now);
  const today = `${date.year}-${date.month}-${date.day}`;
  const monthStart = `${date.year}-${date.month}-01`;
  const [members, ministries, attendance, visitors, finance, leadership, engagement] = await Promise.all([
    canMembers ? safeLoad(() => listMembers()) : Promise.resolve(null),
    canMinistries ? safeLoad(() => listMinistries()) : Promise.resolve(null),
    canAttendance ? safeLoad(() => getAttendanceReport()) : Promise.resolve(null),
    canVisitors ? safeLoad(() => getVisitorDashboardReport()) : Promise.resolve(null),
    canGiving && canExpenses ? safeLoad(() => getFinanceReport(monthStart, today)) : Promise.resolve(null),
    canViewLeadership && canReports ? safeLoad(() => getLeadershipMinistrySnapshot(today)) : Promise.resolve(null),
    canReports ? safeLoad(() => getEngagementAnalytics(30)) : Promise.resolve(null),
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
    ...(canReports ? [{ label: "Website engagement", href: "/admin/analytics", description: "Track visitors, page views, clicks and downloads" }] : []),
    ...(canAutomation ? [{ label: "Automations", href: "/admin/automation", description: "View scheduled reminders and background tasks" }] : []),
  ];
  return <DashboardClient
    date={now.toISOString()}
    membersCount={members ? memberRows.length : canMembers ? null : null}
    activeMembers={activeMembers}
    inactiveMembers={memberRows.length - activeMembers}
    recentMembers={memberRows.slice(0, 6)}
    ministriesCount={ministries ? ministryRows.length : canMinistries ? null : null}
    activeMinistriesCount={activeMinistries.length}
    activeMinistries={activeMinistries.slice(0, 5)}
    totalMinistries={ministryRows.length}
    attendance={attendance ? { checkins: attendance.totals.checkins, sessions: attendance.totals.sessions, uniqueMembers: attendance.totals.unique_members, guests: attendance.totals.unique_visitors + attendance.totals.guest_checkins } : null}
    visitors={visitors ? { total: visitors.summary.total, newVisitors: visitors.summary.new_visitors, followUpsDue: visitors.summary.follow_ups_due, recent: visitors.recent.slice(0, 3) } : null}
    finance={finance ? { giving: Number(financeTotals?.net_giving ?? 0), expenses: (finance.byExpense ?? []).reduce((sum, row) => sum + Number(row.amount), 0) } : null}
    quickLinks={quickLinks}
    leadership={leadership}
    engagement={engagement ? { visitors: Number(engagement.summary.visitors), views: Number(engagement.summary.page_views), clicks: Number(engagement.summary.clicks), resource_views:Number(engagement.summary.resource_views), downloads: Number(engagement.summary.downloads) } : null}
    permissions={{ members: canMembers, ministries: canMinistries, attendance: canAttendance, visitors: canVisitors, finance: canGiving && canExpenses, leadership: canViewLeadership && canReports, analytics: canReports }}
  />;
}
