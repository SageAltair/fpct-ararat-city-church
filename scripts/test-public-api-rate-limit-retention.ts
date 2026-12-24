import assert from "node:assert/strict";
import { cleanupExpiredPublicApiRateLimits } from "../src/lib/security/public-api-rate-limit-retention";

async function main() {
  const calls: Array<{ sql: string; params: unknown[] }> = [];
  const deleted = await cleanupExpiredPublicApiRateLimits({
    query: async (sql: string, params: unknown[] = []) => {
      calls.push({ sql, params });
      return { rowCount: 3, rows: [] };
    },
  } as never);

  assert.equal(deleted, 3);
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /DELETE FROM public\.public_api_rate_limits WHERE expires_at <= now\(\)/);
  assert.deepEqual(calls[0].params, []);

  const noRows = await cleanupExpiredPublicApiRateLimits({
    query: async () => ({ rowCount: null, rows: [] }),
  } as never);
  assert.equal(noRows, 0, "A null rowCount should safely return zero.");

  console.log("PASS: retention helper deletes only expired public rate-limit counters and reports affected rows.");
}

void main().catch((error) => { console.error(error); process.exitCode = 1; });
