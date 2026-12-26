import { NextRequest, NextResponse } from "next/server";
import { persistOperationalFailure } from "@/lib/observability/operational-events";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { withCronLock } from "@/lib/cron-lock";
import { beginAutomationRun, finishAutomationRun } from "@/modules/website/infrastructure/automation-runs";
import { createDailyVisitorFollowUpReminders } from "@/modules/visitors/infrastructure/follow-up-reminders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function run(request: NextRequest) {
  if (!process.env.CRON_SECRET || process.env.CRON_SECRET.length < 32 || /\s/.test(process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "CRON_SECRET is missing or too weak." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  return withCronLock("visitor_follow_up_daily", async () => {
    const runId = await beginAutomationRun("visitor_follow_up_daily");
    try {
      const result = await createDailyVisitorFollowUpReminders();
      await finishAutomationRun(runId, "succeeded", result);
      return NextResponse.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      await finishAutomationRun(runId, "failed", {}, "Visitor follow-up reminder job failed.");
      await persistOperationalFailure({ event: "scheduled_job_failed", operation: "visitor_follow_up_daily" });
      return NextResponse.json({ error: "Visitor follow-up reminder job failed." }, { status: 500, headers: { "Cache-Control": "no-store" } });
    }
  });
}

export async function GET(request: NextRequest) { return run(request); }
export async function POST(request: NextRequest) { return run(request); }
