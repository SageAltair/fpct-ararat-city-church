import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, databasePool } from "./index";
import type { ChurchPermission } from "./permissions";

export async function getCurrentSession() {
  return auth.api.getSession({ headers: await headers() });
}

export async function requireSession() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  return session;
}

export async function hasPermission(
  userId: string,
  resource: ChurchPermission,
  actions: string[],
) {
  const result = await auth.api.userHasPermission({
    body: {
      userId,
      permissions: { [resource]: actions },
    },
  });
  if (!result.success) return false;

  // A portal role is not a substitute for current church membership. Check
  // the live member record on every authorization decision so status changes
  // and archival take effect immediately, including for existing sessions.
  const account = await databasePool.query<{ role: string; has_member_record: boolean; active_member: boolean }>(
    'SELECT u.role, EXISTS (SELECT 1 FROM app.members m WHERE m.auth_user_id=u.id) AS has_member_record, EXISTS (SELECT 1 FROM app.members m WHERE m.auth_user_id=u.id AND m.membership_status=\'active\' AND m.deleted_at IS NULL) AS active_member FROM public."user" u WHERE u.id=$1 LIMIT 1',
    [userId],
  );
  const user = account.rows[0];
  if (!user) return false;
  // This also suspends elevated staff roles when their linked church record
  // is made inactive or archived. Unlinked bootstrap administrators remain usable.
  if ((user.has_member_record || user.role === "member") && !user.active_member) return false;
  return true;
}

export async function requirePermission(
  resource: ChurchPermission,
  actions: string[],
) {
  const session = await requireSession();
  if (!(await hasPermission(session.user.id, resource, actions))) {
    redirect("/member");
  }
  return session;
}
