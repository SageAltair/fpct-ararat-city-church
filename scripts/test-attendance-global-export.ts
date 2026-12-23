import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { churchRoles } from "../src/lib/auth/permissions";

const route = readFileSync(resolve(process.cwd(), "src/app/api/attendance/export/route.ts"), "utf8");
const page = readFileSync(resolve(process.cwd(), "src/app/admin/attendance/page.tsx"), "utf8");
const sessionExport = readFileSync(resolve(process.cwd(), "src/app/api/attendance/[id]/export/route.ts"), "utf8");

for (const role of ["super_admin", "church_admin", "secretary"] as const) {
  assert.equal(churchRoles[role].authorize({ attendance: ["export"] } as never).success, true, role + " may export attendance");
}
for (const role of ["pastor", "ministry_leader", "finance_officer", "media_editor", "member"] as const) {
  assert.equal(churchRoles[role].authorize({ attendance: ["export"] } as never).success, false, role + " cannot export global attendance");
}

assert.match(route, /auth\.api\.getSession/);
assert.match(route, /hasPermission\(session\.user\.id, "attendance", \["export"\]\)/);
assert.match(route, /validDate\(from\)/);
assert.match(route, /validDate\(to\)/);
assert.match(route, /from > to/);
assert.match(route, /SESSION_TYPES\.includes/);
assert.match(route, /SESSION_STATUSES\.includes/);
assert.match(route, /s\.session_date >= \$1::date/);
assert.match(route, /s\.session_date <= \$2::date/);
assert.match(route, /s\.session_type = \$3/);
assert.match(route, /s\.status = \$4/);
assert.match(route, /LIMIT \$6/);
assert.match(route, /MAX_EXPORT_ROWS = 20_000/);
assert.match(route, /status: 413/);
assert.match(route, /csvCell/);
assert.match(route, /attendance\.global_exported/);
assert.match(route, /records_exported/);
assert.match(route, /filters:/);
assert.match(route, /visitor_details_included: canReadVisitors/);
assert.match(route, /NOT \$5::boolean THEN 'Visitor'/);
assert.match(route, /Africa\/Dar_es_Salaam/);
assert.match(route, /Cache-Control/);
assert.match(page, /hasPermission\(s\.user\.id,"attendance",\["export"\]\)/);
assert.match(page, /action="\/api\/attendance\/export"/);
assert.match(page, /name="from"/);
assert.match(page, /name="to"/);
assert.match(page, /name="sessionType"/);
assert.match(page, /name="status"/);
assert.match(sessionExport, /attendance\.exported/);
assert.equal((sessionExport.match(/attendance\.exported/g) ?? []).length, 1, "single-session export must audit once");
console.log("PASS: global attendance export authorization, filters, privacy, limits, audit, UI and legacy audit regression.");
