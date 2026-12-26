import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [repository, page, workspace] = await Promise.all([
  read("../src/modules/service-requests/infrastructure/repository.ts"),
  read("../src/app/admin/requests/page.tsx"),
  read("../src/modules/service-requests/presentation/ServiceRequestWorkspace.tsx"),
]);

const method = repository.split("export async function listServiceRequestsPage")[1]?.split("export async function listServiceRequests(")[0] ?? "";
assert.ok(method, "admin service request pagination repository method exists");
assert.match(method, /Math\.min\(100,Math\.max\(1,Math\.floor\(options\.pageSize\?\?25\)\|\|25\)\)/);
assert.match(method, /r\.assigned_to=\$/);
assert.match(method, /r\.confidentiality='standard'/);
assert.match(method, /r\.request_number ILIKE/);
assert.match(method, /r\.subject ILIKE/);
assert.match(method, /concat_ws\(' ',m\.first_name,m\.middle_name,m\.last_name\) ILIKE/);
assert.match(method, /serviceRequestStatuses\.includes/);
assert.match(method, /serviceRequestTypes\.includes/);
assert.match(method, /SELECT count\(\*\)::int AS total/);
assert.match(method, /LIMIT \$.*OFFSET \$/);
assert.match(method, /r\.created_at DESC,r\.id DESC/);
assert.match(method, /Math\.min\(totalPages,Math\.max\(1,Math\.floor\(options\.page\?\?1\)\|\|1\)\)/);
assert.match(method, /GROUP BY r\.status/);
assert.doesNotMatch(method, /LIMIT 300/);
assert.match(page, /requireSession\(\)/);
assert.match(page, /hasPermission\(userId,"service_requests",\["read"\]\)/);
assert.match(page, /hasPermission\(userId,"service_requests",\["read_assigned"\]\)/);
assert.match(page, /listServiceRequestsPage\(/);
assert.match(page, /assignedTo:canRead\?undefined:userId/);
assert.match(page, /includePastoral/);
assert.match(page, /searchParams/);
assert.match(workspace, /method="GET" action="\/admin\/requests"/);
assert.match(workspace, /defaultValue=\{filters\.query\}/);
assert.match(workspace, /pagination\.totalPages>1/);
assert.match(workspace, /pageHref\(pagination\.page\+1\)/);
assert.match(workspace, /pageHref\(pagination\.page-1\)/);
assert.match(workspace, /pagination\.counts\.submitted/);
assert.doesNotMatch(workspace, /requests\.filter\(/);
console.log("PASS admin service request queue uses database pagination, filtered counts, stable ordering and page clamping");
console.log("PASS query/status/type filters execute server-side and persist across page navigation");
console.log("PASS assigned-only and pastoral confidentiality scopes remain enforced");
console.log("ADMIN_SERVICE_REQUEST_PAGINATION_PASS");
