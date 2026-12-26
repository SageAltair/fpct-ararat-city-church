import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isMigrationChecksumCompatible, migrationChecksum, normalizeMigrationSql } from "./migration-checksum";

const lf = "CREATE TABLE app.example (id text PRIMARY KEY);\nCOMMENT ON TABLE app.example IS 'stable';\n";
const crlf = lf.replace(/\n/g, "\r\n");
const bom = "\uFEFF" + crlf;

assert.equal(normalizeMigrationSql(crlf), lf);
assert.equal(migrationChecksum(lf), migrationChecksum(crlf));
assert.equal(migrationChecksum(lf), migrationChecksum(bom));
assert.notEqual(migrationChecksum(lf), migrationChecksum(lf.replace("stable", "changed")));
assert.equal(isMigrationChecksumCompatible("new_migration.sql", migrationChecksum(lf), migrationChecksum(lf)), true);

const recovered0037 = readFileSync("database/migrations/0037_engagement_analytics.sql", "utf8");
const recovered0037Canonical = migrationChecksum(recovered0037);
const recovered0037Ledger = "d7add3c03c3ba13bcc7e7eb44ee9ad5b801914de82fb209cf9dd475249282a47";
assert.equal(recovered0037Canonical, "6605916936824d99936268d5986d26a2161d8cf97ffe3fae9f17010368acc1c7");
assert.equal(isMigrationChecksumCompatible("0037_engagement_analytics.sql", recovered0037Canonical, recovered0037Ledger), true);
assert.equal(isMigrationChecksumCompatible("0037_engagement_analytics.sql", migrationChecksum(recovered0037.replace("DELETE", "UPDATE")), recovered0037Ledger), false);
assert.equal(isMigrationChecksumCompatible("another_migration.sql", recovered0037Canonical, recovered0037Ledger), false);
assert.equal(isMigrationChecksumCompatible("0037_engagement_analytics.sql", recovered0037Canonical, "0".repeat(64)), false);

console.log("Migration checksum verification: PASS (canonical line endings, exact recovered legacy checksum, and tamper rejection)");
