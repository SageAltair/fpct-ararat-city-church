import { redirect } from "next/navigation";
import { getCurrentSession, hasPermission } from "@/lib/auth/guards";
import type { ChurchPermission } from "@/lib/auth/permissions";
import AdminShell from "./AdminShell";

type NavigationItem = { label: string; href: string; anyOf: { resource: ChurchPermission; action: string }[] };
type NavigationGroup = { label: string; items: NavigationItem[] };

// Navigation follows the work staff do, not the application's technical modules.
// Visibility remains permission-driven; this is not an authorization boundary.
const navigation: NavigationGroup[] = [
  { label: "People", items: [
    { label: "Members", href: "/admin/members", anyOf: [{ resource: "members", action: "read" }] },
    { label: "Visitors", href: "/admin/visitors", anyOf: [{ resource: "visitors", action: "read" }] },
    { label: "Ministries", href: "/admin/ministries", anyOf: [{ resource: "ministries", action: "read" }] },
  ] },
  { label: "Gatherings", items: [
    { label: "Attendance", href: "/admin/attendance", anyOf: [{ resource: "attendance", action: "read" }] },
  ] },
  { label: "Care", items: [
    { label: "Pastoral care", href: "/admin/care", anyOf: [{ resource: "prayer_requests", action: "read" }, { resource: "prayer_requests", action: "read_own" }, { resource: "pastoral_care", action: "read" }, { resource: "discipleship", action: "read" }] },
    { label: "Member requests", href: "/admin/requests", anyOf: [{ resource: "service_requests", action: "read" }, { resource: "service_requests", action: "read_assigned" }] },
  ] },
  { label: "Publish", items: [
    { label: "Publishing studio", href: "/admin/content", anyOf: [{ resource: "events", action: "read" }, { resource: "sermons", action: "read" }, { resource: "media", action: "read" }] },
    { label: "Communication", href: "/admin/communication", anyOf: [{ resource: "announcements", action: "read" }, { resource: "email_campaigns", action: "read" }] },
  ] },
  { label: "Money", items: [
    { label: "Finance", href: "/admin/finance", anyOf: [{ resource: "giving", action: "read" }, { resource: "giving", action: "record" }, { resource: "expenses", action: "read" }, { resource: "expenses", action: "create" }] },
  ] },
  { label: "Reports", items: [
    { label: "Reports & analytics", href: "/admin/reports", anyOf: [{ resource: "reports", action: "read" }] },
    { label: "Engagement analytics", href: "/admin/analytics", anyOf: [{ resource: "settings", action: "read" }] },
  ] },
  { label: "Settings", items: [
    { label: "Church settings", href: "/admin/settings", anyOf: [{ resource: "settings", action: "read" }] },
    { label: "Automations", href: "/admin/automation", anyOf: [{ resource: "settings", action: "read" }] },
  ] },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  // Keep permission checks sequential: the staging and production session poolers
  // have bounded client pools, and parallel checks can exhaust them on page render.
  const groups: { label: string; items: { label: string; href: string }[] }[] = [];
  for (const group of navigation) {
    const items: { label: string; href: string }[] = [];
    for (const item of group.items) {
      let allowed = false;
      for (const permission of item.anyOf) {
        if (await hasPermission(session.user.id, permission.resource, [permission.action])) {
          allowed = true;
          break;
        }
      }
      if (allowed) items.push({ label: item.label, href: item.href });
    }
    if (items.length) groups.push({ label: group.label, items });
  }

  return <AdminShell userName={session.user.name ?? "Church user"} role={session.user.role ?? "member"} groups={groups}>{children}</AdminShell>;
}
