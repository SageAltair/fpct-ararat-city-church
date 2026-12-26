import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [repository, page, dashboard, api] = await Promise.all([
  read("../src/modules/ministries/infrastructure/repository.ts"),
  read("../src/app/admin/ministries/page.tsx"),
  read("../src/app/admin/page.tsx"),
  read("../src/app/api/ministries/route.ts"),
]);

const paged = repository.split("export async function listMinistriesPage")[1]?.split("export async function getMinistryDashboardSummary")[0] ?? "";
assert.ok(paged, "dedicated paginated ministry query exists");
assert.match(paged, /const pageSize=24/);
assert.match(paged, /search\.trim\(\)\.slice\(0,100\)/);
assert.match(paged, /SELECT count\(\*\)::int AS total FROM app\.ministries m WHERE /);
assert.match(paged, /m\.status<>'archived'/);
assert.match(paged, /m\.name ILIKE .*m\.ministry_number ILIKE/);
assert.match(paged, /mine\.assignment_role IN \('leader','assistant_leader'\)/);
assert.match(paged, /Math\.min\(totalPages,Math\.max\(1,Number\.isInteger\(requestedPage\)\?requestedPage:1\)\)/);
assert.match(paged, /ORDER BY CASE m\.status WHEN 'active' THEN 0 ELSE 1 END,m\.name,m\.id LIMIT \$3 OFFSET \$4/);
assert.match(paged, /\[normalizedSearch,leaderUserId\?\?null,pageSize,\(page-1\)\*pageSize\]/);
assert.match(paged, /return \{items:result\.rows as Ministry\[\],page,pageSize,total,totalPages\}/);

assert.match(page, /requireSession\(\)/);
assert.match(page, /hasPermission\(s\.user\.id,"ministries",\["read"\]\)/);
assert.match(page, /listMinistriesPage\(query,leaderUserId,requestedPage\)/);
assert.match(page, /name="q" maxLength=\{100\}/);
assert.match(page, /pageHref\(result\.page-1\)/);
assert.match(page, /pageHref\(result\.page\+1\)/);
assert.match(page, /rel="prev"/);
assert.match(page, /rel="next"/);
assert.match(page, /canCreate&&/);
assert.match(page, /canExport&&/);
assert.match(page, /MinistryCreateForm/);

assert.match(dashboard, /listMinistries\(/, "dashboard keeps the existing unpaged summary list");
assert.match(api, /listMinistries\(/, "API contract remains on its existing list function");
console.log("PASS ministry directory uses a dedicated 24-item server-side page with a full filtered count");
console.log("PASS search, page clamping, deterministic ordering and ministry-leader scoping are preserved");
console.log("PASS read/create/export permissions and dashboard/API list callers remain unchanged");
console.log("MINISTRY_DIRECTORY_PAGINATION_PASS");
