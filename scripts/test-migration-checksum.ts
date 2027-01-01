import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isMigrationChecksumCompatible, migrationChecksum, normalizeMigrationSql } from "./migration-checksum";
import { isSermon0048ApprovalValid, SERMON_0048_MANIFEST_HASH } from "./migration-0048-catalog-attestation";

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

const applied0048 = "0aa76c5b3c84dc7d8fff292479f3b78f1faf605603e7f989d18eb69463f2dbe8";
const current0048 = readFileSync("database/migrations/0048_sermon_featured_image.sql", "utf8");
const current0048Canonical = migrationChecksum(current0048);
assert.equal(current0048Canonical, "589f4fd0f144b81f7a348933081eccf379a96a0407840618b62c16a91cb4731c");
assert.equal(isMigrationChecksumCompatible("0048_sermon_featured_image.sql", current0048Canonical, applied0048), false);
assert.equal(isSermon0048ApprovalValid(SERMON_0048_MANIFEST_HASH), true);
assert.equal(isSermon0048ApprovalValid("0".repeat(64)), false);
assert.equal(isSermon0048ApprovalValid(undefined), false);

console.log("Migration checksum verification: PASS (canonical line endings, exact recovered legacy checksum, pinned 0048 attestation approval, and tamper rejection)");
