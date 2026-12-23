import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { csvCell } from "../src/lib/csv";
import { parseCsv } from "../src/lib/csv-parser";
import { isValidCsvDateTime, normalizeCsvDateTime } from "../src/lib/csv-date";

assert.equal(csvCell("=1+1"), "\"'=1+1\"");
assert.equal(csvCell("  @SUM(A1:A2)"), "\"'  @SUM(A1:A2)\"");
assert.equal(csvCell("+cmd|' /C calc'!A0"), "\"'+cmd|' /C calc'!A0\"");
assert.equal(csvCell("Normal, \"quoted\" text"), "\"Normal, \"\"quoted\"\" text\"");
assert.equal(csvCell(1250), "\"1250\"");
assert.equal(csvCell("\uFEFF=1+1"), "\"'\uFEFF=1+1\"");
assert.equal(csvCell("\u00A0+SUM(A1:A2)"), "\"'\u00A0+SUM(A1:A2)\"");
assert.equal(csvCell("\t@SUM(A1:A2)"), "\"'\t@SUM(A1:A2)\"");

const parsed = parseCsv('name,notes\r\n"Jane, Doe","line one\r\nline two"\r\n"Quoted ""name""",plain\r\n');
assert.deepEqual(parsed, [
  ["name", "notes"],
  ["Jane, Doe", "line one\r\nline two"],
  ['Quoted "name"', "plain"],
]);
assert.throws(() => parseCsv('name,notes\n"bad"suffix,value'), /closing quote/);
assert.throws(() => parseCsv('name,notes\nab"cd,value'), /Unexpected quote/);
assert.throws(() => parseCsv('name,notes\n"unclosed,value'), /Unclosed quoted/);

assert.equal(normalizeCsvDateTime("2026-12-25 08:00"), "2026-12-25T08:00+03:00");
assert.equal(isValidCsvDateTime("2026-12-25 08:00"), true);
assert.equal(isValidCsvDateTime("2026-12-25T08:00:00Z"), true);
assert.equal(isValidCsvDateTime("2026-02-31T08:00+03:00"), false);
assert.equal(isValidCsvDateTime("2026-12-25T24:00+03:00"), false);
assert.equal(isValidCsvDateTime("2026-12-25T08:00+14:01"), false);
assert.equal(isValidCsvDateTime("2026-12-25"), false);

const templates = [
  "attendance-import-template.csv",
  "expenses-import-template.csv",
  "giving-import-template.csv",
  "members-import-template.csv",
  "ministries-import-template.csv",
  "ministry-assignments-import-template.csv",
  "published-content-import-template.csv",
  "visitors-import-template.csv",
];
for (const name of templates) {
  const lines = readFileSync(resolve(process.cwd(), "public/templates", name), "utf8")
    .replace(/^\uFEFF/, "").trimEnd().split(/\r?\n/);
  assert.equal(lines.length, 1, name + " must be a header-only template");
}

const contentImport = readFileSync(resolve(process.cwd(), "src/app/api/content/import/route.ts"), "utf8");
assert.match(contentImport, /isValidCsvDateTime/);
const attendanceExport = readFileSync(resolve(process.cwd(), "src/app/api/attendance/[id]/export/route.ts"), "utf8");
assert.match(attendanceExport, /listAttendanceRecords\(id,canReadVisitors,20001\)/);
assert.match(attendanceExport, /status:413/);
const reportExport = readFileSync(resolve(process.cwd(), "src/app/api/reports/export/route.ts"), "utf8");
assert.match(reportExport, /data\.rows\.length>20000/);

const reportRepository = readFileSync(resolve(process.cwd(), "src/modules/reports/infrastructure/repository.ts"), "utf8");
assert.equal((reportRepository.match(/LIMIT 20001/g) ?? []).length, 4, "all detailed report exports must have a bounded SQL result");

console.log("PASS: CSV escaping, formula injection, parsing, strict event dates, safe templates and export caps.");
