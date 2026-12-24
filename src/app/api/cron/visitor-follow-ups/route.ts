import { NextRequest, NextResponse } from "next/server";
import { getCronAuthorizationFailure } from "@/lib/cron-auth";
import { beginAutomationRun, finishAutomationRun } from "@/modules/website/infrastructure/automation-runs";
import { createDailyVisitorFollowUpReminders } from "@/modules/visitors/infrastructure/follow-up-reminders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function run(request: NextRequest) {
  const authFailure = getCronAuthorizationFailure(request);
  if (authFailure === "misconfigured") {
    return NextResponse.json({ error: "CRON_SECRET is missing or too weak." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (authFailure) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  let runId: string | null;
  try {
    runId = await beginAutomationRun("visitor_follow_up_daily");
  } catch (error) {
    console.error("Visitor follow-up job could not acquire its execution lock", error);
    return NextResponse.json({ error: "Scheduled job could not start." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (!runId) {
    return NextResponse.json({ ok: true, skipped: true, reason: "already_running" }, { status: 200, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const result = await createDailyVisitorFollowUpReminders();
    await finishAutomationRun(runId, "succeeded", result);
    return NextResponse.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    await finishAutomationRun(runId, "failed", {}, "Visitor follow-up reminder job failed.");
    console.error("Visitor follow-up reminder job failed", error);
    return NextResponse.json({ error: "Visitor follow-up reminder job failed." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}

export async function GET(request: NextRequest) {
  return run(request);
}
