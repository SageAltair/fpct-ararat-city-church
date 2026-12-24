import { databasePool } from "@/lib/auth";

const STALE_RUN_AFTER = "2 hours";

export async function beginAutomationRun(key: string): Promise<string | null> {
  const client = await databasePool.connect();

  try {
    await client.query("BEGIN");
    await client.query(
      `UPDATE app.automation_runs
       SET status='failed',
           completed_at=now(),
           error='Recovered stale execution after 2 hours without completion.'
       WHERE automation_key=$1
         AND status='running'
         AND started_at < now() - interval '${STALE_RUN_AFTER}'`,
      [key],
    );

    const result = await client.query(
      `INSERT INTO app.automation_runs(automation_key,status)
       VALUES($1,'running')
       ON CONFLICT (automation_key) WHERE status='running' DO NOTHING
       RETURNING id`,
      [key],
    );

    await client.query("COMMIT");
    return result.rows[0]?.id ?? null;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function finishAutomationRun(
  id: string | null,
  status: "succeeded" | "partial" | "failed",
  result: Record<string, unknown> = {},
  error: string | null = null,
) {
  if (!id) return false;

  try {
    const updated = await databasePool.query(
      "UPDATE app.automation_runs SET status=$2,completed_at=now(),result=$3::jsonb,error=$4 WHERE id=$1 AND status='running' RETURNING id",
      [id, status, JSON.stringify(result), error?.slice(0, 1000) ?? null],
    );
    if (!updated.rowCount) {
      console.error("Automation run completion was not recorded", { runId: id, requestedStatus: status });
      return false;
    }
    return true;
  } catch (cause) {
    console.error("Automation run completion could not be recorded", { runId: id, cause });
    return false;
  }
}

export async function getAutomationHistory() {
  const result = await databasePool.query(`SELECT DISTINCT ON(automation_key) automation_key,status,started_at,completed_at,result,error
    FROM app.automation_runs ORDER BY automation_key,started_at DESC LIMIT 20`);
  return result.rows;
}
