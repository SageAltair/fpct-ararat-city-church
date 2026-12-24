import type { Pool } from "pg";
import { databasePool } from "@/lib/auth";

type Queryable = Pick<Pool, "query">;

export async function beginAutomationRun(key: string, db: Queryable = databasePool): Promise<string> {
  const result = await db.query<{ id: string }>(
    "INSERT INTO app.automation_runs(automation_key,status) VALUES($1,'running') RETURNING id",
    [key],
  );
  const id = result.rows[0]?.id;
  if (!id) throw new Error("Automation run could not be recorded.");
  return id;
}

export async function finishAutomationRun(
  id: string,
  status: "succeeded" | "partial" | "failed",
  result: Record<string, unknown> = {},
  error: string | null = null,
  db: Queryable = databasePool,
): Promise<void> {
  const update = await db.query(
    "UPDATE app.automation_runs SET status=$2,completed_at=now(),result=$3::jsonb,error=$4 WHERE id=$1 AND status='running'",
    [id, status, JSON.stringify(result), error?.slice(0, 1000) ?? null],
  );
  if (update.rowCount !== 1) throw new Error("Automation run completion was not recorded.");
}

export async function getAutomationHistory() {
  const result = await databasePool.query(`SELECT DISTINCT ON(automation_key) automation_key,status,started_at,completed_at,result,error
    FROM app.automation_runs ORDER BY automation_key,started_at DESC LIMIT 20`);
  return result.rows;
}
