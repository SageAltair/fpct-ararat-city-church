import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { withCronLock } from "@/lib/cron-lock";
import { dispatchOperationalAlerts } from "@/lib/observability/operational-alert-dispatcher";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function run(request: NextRequest) {
  if (!process.env.CRON_SECRET || process.env.CRON_SECRET.length < 32 || /\s/.test(process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "CRON_SECRET is missing or too weak." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  return withCronLock("operational_alert_delivery", async () => {
    try {
      const result = await dispatchOperationalAlerts();
      return NextResponse.json({ ok: result.failed === 0, ...result }, {
        status: result.failed === 0 ? 200 : 207,
        headers: { "Cache-Control": "no-store" },
      });
    } catch {
      return NextResponse.json({ error: "Operational alert dispatch could not run safely." }, {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      });
    }
  });
}

export async function GET(request: NextRequest) { return run(request); }
export async function POST(request: NextRequest) { return run(request); }
