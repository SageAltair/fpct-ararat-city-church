import { createHash } from "node:crypto";

/** Canonicalize SQL text so Git's Windows CRLF checkout cannot change migration identity. */
export function normalizeMigrationSql(rawSql: string): string {
  return rawSql.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
}

export function migrationChecksum(rawSql: string): string {
  return createHash("sha256").update(normalizeMigrationSql(rawSql), "utf8").digest("hex");
}

/**
 * Exact historical checksums recorded before canonical line-ending hashing was introduced.
 * Each entry is allowed only when BOTH the immutable ledger checksum and the current
 * canonical SQL checksum match the independently recovered source. Never add an entry
 * without recovering and hashing the original applied SQL bytes.
 */
const verifiedHistoricalChecksums: Record<string, { appliedChecksum: string; canonicalChecksum: string }> = {
  "0037_engagement_analytics.sql": {
    appliedChecksum: "d7add3c03c3ba13bcc7e7eb44ee9ad5b801914de82fb209cf9dd475249282a47",
    canonicalChecksum: "6605916936824d99936268d5986d26a2161d8cf97ffe3fae9f17010368acc1c7",
  },
};

/**
 * Verify either the current canonical checksum or a narrowly allowlisted, independently
 * recovered historical checksum. SQL edits still fail because the canonical hash must match.
 */
export function isMigrationChecksumCompatible(
  name: string,
  currentCanonicalChecksum: string,
  recordedChecksum: string,
): boolean {
  if (currentCanonicalChecksum === recordedChecksum) return true;
  const historical = verifiedHistoricalChecksums[name];
  return Boolean(
    historical &&
    historical.appliedChecksum === recordedChecksum &&
    historical.canonicalChecksum === currentCanonicalChecksum,
  );
}
