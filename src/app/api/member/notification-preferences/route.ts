import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import {
  getMyNotificationPreferences,
  saveMyNotificationPreferences,
  type MemberNotificationPreferences,
} from "@/modules/communication/infrastructure/notification-preferences";

export const runtime = "nodejs";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "notifications", ["read_own"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  const preferences = await getMyNotificationPreferences(session.user.id);
  return NextResponse.json({ preferences }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "notifications", ["update_own"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  let input: Partial<MemberNotificationPreferences>;
  try {
    input = await request.json() as Partial<MemberNotificationPreferences>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const keys = ["announcements_enabled", "ministry_updates_enabled", "events_enabled", "church_updates_enabled"] as const;
  if (keys.some((key) => typeof input[key] !== "boolean")) {
    return NextResponse.json({ error: "All notification preferences must be boolean values." }, { status: 422 });
  }

  const preferences = await saveMyNotificationPreferences(session.user.id, input as MemberNotificationPreferences);
  return NextResponse.json({ success: true, preferences });
}
