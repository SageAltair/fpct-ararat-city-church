import { NextResponse } from "next/server";
import type { Pool, PoolClient } from "pg";
import { databasePool } from "@/lib/auth";

/** Must be called inside an open transaction. Transaction-scoped advisory locks
 * remain pinned to one backend when the runtime uses a transaction pooler. */
export async function tryAcquireCronLock(client: Pick<PoolClient, "query">, jobName: string): Promise<boolean> {
  if (!/^[a-z][a-z0-9_]{2,63}$/.test(jobName)) throw new Error("Invalid cron job key.");
  const result = await client.query<{ acquired: boolean }>(
    "SELECT pg_try_advisory_xact_lock(hashtext('fpct-cron'), hashtext($1)) AS acquired",
    [jobName],
  );
  return result.rows[0]?.acquired === true;
}

/** Hold a transaction-scoped lock for the full job. COMMIT/ROLLBACK and
 * connection loss release it automatically, including through transaction poolers. */
export async function withCronLock(
  jobName: string,
  work: () => Promise<NextResponse>,
  pool: Pick<Pool, "connect"> = databasePool,
): Promise<NextResponse> {
  let client: PoolClient | undefined;
  let transactionOpen = false;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    transactionOpen = true;
    const acquired = await tryAcquireCronLock(client, jobName);
    if (!acquired) {
      await client.query("ROLLBACK");
      transactionOpen = false;
      return NextResponse.json(
        { error: "This scheduled job is already running." },
        { status: 409, headers: { "Retry-After": "60", "Cache-Control": "no-store" } },
      );
    }
    const response = await work();
    await client.query("COMMIT");
    transactionOpen = false;
    return response;
  } catch (error) {
    console.error("Scheduled job lock or execution setup failed.", error);
    return NextResponse.json(
      { error: "Scheduled job could not start safely." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  } finally {
    if (client) {
      let discardConnection: Error | undefined;
      if (transactionOpen) {
        try { await client.query("ROLLBACK"); }
        catch (error) {
          console.error("Scheduled job lock transaction cleanup failed.", error);
          discardConnection = error instanceof Error ? error : new Error("Cron lock transaction cleanup failed.");
        }
      }
      client.release(discardConnection);
    }
  }
}
