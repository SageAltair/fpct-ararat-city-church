import { createHash } from "node:crypto";

/** Canonicalize SQL text so Git's Windows CRLF checkout cannot change migration identity. */
export function normalizeMigrationSql(rawSql: string): string {
  return rawSql.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
}

export function migrationChecksum(rawSql: string): string {
  return createHash("sha256").update(normalizeMigrationSql(rawSql), "utf8").digest("hex");
}
