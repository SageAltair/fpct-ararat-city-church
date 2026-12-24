import assert from "node:assert/strict";
import { migrationChecksum, normalizeMigrationSql } from "./migration-checksum";

const lf = "CREATE TABLE app.example (id text PRIMARY KEY);\nCOMMENT ON TABLE app.example IS 'stable';\n";
const crlf = lf.replace(/\n/g, "\r\n");
const bom = "\uFEFF" + crlf;

assert.equal(normalizeMigrationSql(crlf), lf);
assert.equal(migrationChecksum(lf), migrationChecksum(crlf));
assert.equal(migrationChecksum(lf), migrationChecksum(bom));
assert.notEqual(migrationChecksum(lf), migrationChecksum(lf.replace("stable", "changed")));

console.log("Migration checksum normalization: PASS (LF, CRLF and BOM produce stable identity; SQL changes remain detectable)");
