import { NextResponse } from "next/server";
import { databasePool } from "@/lib/auth";
import { evaluateHealthChecks } from "@/lib/observability/health-check";
import { persistOperationalFailure, resolveOperationalRecovery } from "@/lib/observability/operational-events";
import { checkMediaStorageHealth } from "@/modules/media/infrastructure/storage";

export const runtime = "nodejs";

export async function GET() {
  const result = await evaluateHealthChecks(
    () => databasePool.query("SELECT 1"),
    checkMediaStorageHealth,
    persistOperationalFailure,
    resolveOperationalRecovery,
  );
  const { httpStatus, ...body } = result;
  return NextResponse.json(body, { status: httpStatus });
}
