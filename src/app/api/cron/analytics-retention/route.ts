import { NextRequest, NextResponse } from "next/server";
import { getCronAuthorizationFailure } from "@/lib/cron-auth";
import { beginAutomationRun, finishAutomationRun } from "@/modules/website/infrastructure/automation-runs";
import { cleanupEngagementEvents } from "@/modules/website/infrastructure/engagement-analytics";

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
    runId = await beginAutomationRun("analytics_retention_daily");
  } catch (error) {
    console.error("Analytics retention job could not acquire its execution lock", error);
    return NextResponse.json({ error: "Scheduled job could not start." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (!runId) {
    return NextResponse.json({ ok: true, skipped: true, reason: "already_running" }, { status: 200, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const deleted = await cleanupEngagementEvents();
    const result = { deleted, retentionDays: 180 };
    await finishAutomationRun(runId, "succeeded", result);
    return NextResponse.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    await finishAutomationRun(runId, "failed", {}, "Analytics retention cleanup failed.");
    console.error("Analytics retention cleanup failed", error);
    return NextResponse.json({ error: "Analytics retention cleanup failed." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}

export async function GET(request: NextRequest) {
  return run(request);
}
