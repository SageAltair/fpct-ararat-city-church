import { NextRequest, NextResponse } from "next/server";
import { getCronAuthorizationFailure } from "@/lib/cron-auth";
import { processEventWaitlistPromotions } from "@/modules/events/infrastructure/waitlist";
import { beginAutomationRun, finishAutomationRun } from "@/modules/website/infrastructure/automation-runs";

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
    runId = await beginAutomationRun("event_waitlist_hourly");
  } catch (error) {
    console.error("Event waitlist job could not acquire its execution lock", error);
    return NextResponse.json({ error: "Scheduled job could not start." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (!runId) {
    return NextResponse.json({ ok: true, skipped: true, reason: "already_running" }, { status: 200, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const result = await processEventWaitlistPromotions();
    await finishAutomationRun(runId, result.offersFailed ? "partial" : "succeeded", result);
    return NextResponse.json({ ok: result.offersFailed === 0, ...result }, {
      status: result.offersFailed ? 207 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    await finishAutomationRun(runId, "failed", {}, "Event waitlist promotion failed.");
    console.error("Event waitlist promotion failed", error);
    return NextResponse.json({ error: "Event waitlist promotion failed." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}

export async function GET(request: NextRequest) {
  return run(request);
}
