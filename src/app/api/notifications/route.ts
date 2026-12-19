import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { markAllMyNotificationsRead } from "@/modules/communication/infrastructure/repository";
export const runtime = "nodejs";
export async function PATCH() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "notifications", ["update_own"]))) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  const count = await markAllMyNotificationsRead(session.user.id);
  return NextResponse.json({ success: true, updated: count });
}
