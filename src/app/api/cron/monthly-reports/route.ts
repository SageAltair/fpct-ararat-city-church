import { NextRequest, NextResponse } from "next/server";
import { previousMonthPeriod, sendMonthlyChurchReports } from "@/modules/reports/application/monthly-delivery";
import { getCronAuthorizationFailure } from "@/lib/cron-auth";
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
    runId = await beginAutomationRun("monthly_church_reports");
  } catch (error) {
    console.error("Monthly report job could not acquire its execution lock", error);
    return NextResponse.json({ error: "Scheduled job could not start." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (!runId) {
    return NextResponse.json({ ok: true, skipped: true, reason: "already_running" }, { status: 200, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const result = await sendMonthlyChurchReports(previousMonthPeriod());
    const failures = result.leadership.failed + result.ministries.failed;
    await finishAutomationRun(runId, failures ? "partial" : "succeeded", result);
    return NextResponse.json({ ok: failures === 0, ...result }, { status: failures ? 207 : 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    await finishAutomationRun(runId, "failed", {}, "Monthly report delivery failed.");
    console.error("Monthly report job failed", error);
    return NextResponse.json({ error: "Monthly report delivery failed." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}

export async function GET(request: NextRequest) {
  return run(request);
}
