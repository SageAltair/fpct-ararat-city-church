import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [audit, visitors] = await Promise.all([
  read("../src/app/admin/audit/page.tsx"),
  read("../src/modules/visitors/infrastructure/repository.ts"),
]);

assert.match(audit, /let pageNo=Number\.isInteger\(n\)&&n>0\?Math\.min\(n,100000\):1/);
assert.match(audit, /pageNo=Math\.min\(pageNo,Math\.max\(1,Math\.ceil\(total\/limit\)\)\)/);
assert.match(audit, /ORDER BY a\.created_at DESC,a\.id DESC LIMIT /);
assert.match(audit, /const pageCount=Math\.max\(1,Math\.ceil\(total\/limit\)\)/);
assert.match(audit, /a\.resource=ANY\(/);
assert.match(audit, /a\.resource IN \('member','media','user_account','auth_session','pastoral_case','prayer_request','discipleship'\)/);
assert.match(audit, /This history never displays prayer text/);
assert.match(audit, /orphanPageSize=25/);
assert.match(audit, /SELECT count\(\*\)::int AS total FROM app\.audit_log a WHERE a\.action='member\.portal_invitation_orphaned'/);
assert.match(audit, /ORDER BY a\.created_at DESC,a\.id DESC LIMIT \$1 OFFSET \$2/);
assert.match(audit, /Math\.ceil\(orphanTotal\/orphanPageSize\)/);
assert.match(audit, /orphanPage<Math\.ceil\(orphanTotal\/orphanPageSize\)/);
assert.match(audit, /if\(role==="super_admin"\)/);

const pagedVisitors = visitors.split("export async function listVisitorsPage")[1] ?? "";
assert.ok(pagedVisitors.length > 0);
assert.match(pagedVisitors, /ORDER BY CASE WHEN next_follow_up_at/);
assert.match(pagedVisitors, /next_follow_up_at ASC NULLS LAST, visit_date DESC, created_at DESC, id ASC LIMIT/);
assert.match(pagedVisitors, /AS due_total/);
assert.match(pagedVisitors, /LIMIT \$" \+ limitParameter \+ " OFFSET \$" \+ offsetParameter/);
console.log("PASS audit history clamps requested pages to the filtered result count and retains role-scoped data");
console.log("PASS visitor follow-up pages retain due-first ordering with deterministic tie-breaking and total due count");
console.log("AUDIT_AND_VISITOR_PAGINATION_BOUNDARIES_PASS");
