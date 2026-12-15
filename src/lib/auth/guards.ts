import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./index";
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
  return result.success;
}

export async function requirePermission(
  resource: ChurchPermission,
  actions: string[],
) {
  const session = await requireSession();
  if (!(await hasPermission(session.user.id, resource, actions))) {
    throw new Error("FORBIDDEN: You do not have permission to perform this action.");
  }
  return session;
}
