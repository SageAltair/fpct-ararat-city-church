import { NextRequest, NextResponse } from "next/server";
import { persistOperationalFailure } from "@/lib/observability/operational-events";
import { previousMonthPeriod, sendMonthlyChurchReports } from "@/modules/reports/application/monthly-delivery";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { withCronLock } from "@/lib/cron-lock";
import { beginAutomationRun, finishAutomationRun } from "@/modules/website/infrastructure/automation-runs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function run(request: NextRequest) {
  if (!process.env.CRON_SECRET || process.env.CRON_SECRET.length < 32 || /\s/.test(process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "CRON_SECRET is missing or too weak. Configure a random secret of at least 32 characters." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  return withCronLock("monthly_church_reports", async () => {
      const runId = await beginAutomationRun("monthly_church_reports");
    try {
      const result = await sendMonthlyChurchReports(previousMonthPeriod());
      const failures = result.leadership.failed + result.ministries.failed;
      await finishAutomationRun(runId, failures ? "partial" : "succeeded", result);
      return NextResponse.json({ ok: failures === 0, ...result }, { status: failures ? 207 : 200, headers: { "Cache-Control": "no-store" } });
    } catch {
      await finishAutomationRun(runId, "failed", {}, "Monthly report delivery failed.");
      await persistOperationalFailure({ event: "scheduled_job_failed", operation: "monthly_church_reports" });
      return NextResponse.json({ error: "Monthly report delivery failed." }, { status: 500, headers: { "Cache-Control": "no-store" } });
    }
  });
}
export async function GET(request: NextRequest) { return run(request); }
export async function POST(request: NextRequest) { return run(request); }
