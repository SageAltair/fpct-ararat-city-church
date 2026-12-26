import type { PoolClient } from "pg";

/** Acquire a transaction-scoped advisory lock. Call only after BEGIN. */
export async function tryAcquirePostgresTransactionLock(
  client: Pick<PoolClient, "query">,
  namespace: string,
  key: string,
): Promise<boolean> {
  if (!/^[a-z][a-z0-9-]{2,63}$/.test(namespace)) throw new Error("Invalid advisory-lock namespace.");
  if (!key || key.length > 256) throw new Error("Invalid advisory-lock key.");
  const result = await client.query<{ locked: boolean }>(
    "SELECT pg_try_advisory_xact_lock(hashtext($1), hashtext($2)) AS locked",
    [namespace, key],
  );
  return result.rows[0]?.locked === true;
}
