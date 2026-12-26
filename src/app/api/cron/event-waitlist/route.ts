import { NextRequest, NextResponse } from "next/server";
import { persistOperationalFailure } from "@/lib/observability/operational-events";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { withCronLock } from "@/lib/cron-lock";
import { processEventWaitlistPromotions } from "@/modules/events/infrastructure/waitlist";
import { beginAutomationRun, finishAutomationRun } from "@/modules/website/infrastructure/automation-runs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function run(request: NextRequest) {
  if (!process.env.CRON_SECRET || process.env.CRON_SECRET.length < 32 || /\s/.test(process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "CRON_SECRET is missing or too weak." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  return withCronLock("event_waitlist_hourly", async () => {
    const runId = await beginAutomationRun("event_waitlist_hourly");
    try {
      const result = await processEventWaitlistPromotions();
      await finishAutomationRun(runId, result.offersFailed ? "partial" : "succeeded", result);
      return NextResponse.json({ ok: result.offersFailed === 0, ...result }, {
        status: result.offersFailed ? 207 : 200,
        headers: { "Cache-Control": "no-store" },
      });
    } catch {
      await finishAutomationRun(runId, "failed", {}, "Event waitlist promotion failed.");
      await persistOperationalFailure({ event: "scheduled_job_failed", operation: "event_waitlist_hourly" });
      return NextResponse.json({ error: "Event waitlist promotion failed." }, { status: 500, headers: { "Cache-Control": "no-store" } });
    }
  });
}

export async function GET(request: NextRequest) { return run(request); }
export async function POST(request: NextRequest) { return run(request); }
