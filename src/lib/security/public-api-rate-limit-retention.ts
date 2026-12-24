import type { Pool } from "pg";

type Queryable = Pick<Pool, "query">;

/** Remove expired shared abuse counters. Intended for the daily retention cron. */
export async function cleanupExpiredPublicApiRateLimits(
  queryable?: Queryable,
): Promise<number> {
  const database = queryable ?? (await import("@/lib/auth")).databasePool;
  const result = await database.query(
    "DELETE FROM public.public_api_rate_limits WHERE expires_at <= now()",
  );
  return result.rowCount ?? 0;
}
