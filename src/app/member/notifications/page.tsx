import Link from "next/link";
import { requireSession, hasPermission } from "@/lib/auth/guards";
import { databasePool } from "@/lib/auth";
import { getMyNotificationsPage } from "@/modules/communication/infrastructure/repository";
import { getMyNotificationPreferences } from "@/modules/communication/infrastructure/notification-preferences";
import NotificationList from "./NotificationList";
import NotificationPreferences from "./NotificationPreferences";

export const runtime = "nodejs";

export default async function MemberNotificationsPage({ searchParams }: { searchParams: Promise<{ page?: string; filter?: string }> }) {
  const session = await requireSession();
  const params = await searchParams;
  const requestedPage = Math.max(1, Math.min(100000, Number.parseInt(params.page ?? "1", 10) || 1));
  const requestedFilter = params.filter === "unread" || params.filter === "read" ? params.filter : "all";
  if (!(await hasPermission(session.user.id, "notifications", ["read_own"]))) {
    return <main className="p-10">Notifications are not available for this account.</main>;
  }

  const [notifications, member, preferences, canUpdatePreferences] = await Promise.all([
    getMyNotificationsPage(session.user.id, requestedPage, requestedFilter),
    databasePool.query("SELECT preferred_locale FROM app.members WHERE auth_user_id=$1 AND deleted_at IS NULL LIMIT 1", [session.user.id]),
    getMyNotificationPreferences(session.user.id),
    hasPermission(session.user.id, "notifications", ["update_own"]),
  ]);
  const english = member.rows[0]?.preferred_locale === "en";

  return (
    <main className="min-h-screen bg-[#f6f6f2] px-5 py-10 text-[#263b30]">
      <div className="mx-auto max-w-3xl">
        <Link href="/member" className="text-xs text-[#7b847c]">{english ? "Member portal" : "Eneo la mshirika"}</Link>
        <p className="mt-7 text-[10px] font-bold uppercase tracking-[.2em] text-[#a18450]">FPCT ARARAT CITY CHURCH · SINGIDA</p>
        <h1 className="mt-2 font-serif text-4xl">{english ? "My notifications" : "Arifa zangu"}</h1>
        <p className="mt-2 text-sm text-[#667168]">{english ? "Church announcements and updates addressed to your account." : "Matangazo na taarifa za kanisa zilizotumwa kwenye akaunti yako."}</p>
        <NotificationList initial={notifications.items} english={english} filter={notifications.filter} page={notifications.page} totalPages={notifications.totalPages} total={notifications.total} unreadTotal={notifications.unreadTotal} canUpdate={canUpdatePreferences} />
        {canUpdatePreferences && <NotificationPreferences initial={preferences} english={english} />}
      </div>
    </main>
  );
}
