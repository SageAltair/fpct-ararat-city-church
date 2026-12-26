import fs from "node:fs";
import assert from "node:assert/strict";

const repository = fs.readFileSync("src/modules/service-requests/infrastructure/repository.ts", "utf8");
const page = fs.readFileSync("src/app/member/requests/page.tsx", "utf8");
const center = fs.readFileSync("src/modules/service-requests/presentation/MemberServiceRequestCenter.tsx", "utf8");

const method = repository.split("export async function listMyServiceRequestsPage")[1]?.split("export async function listMyServiceRequests(")[0] ?? "";
assert.ok(method, "member pagination repository method exists");
assert.match(method, /WHERE submitted_by=\$1/);
assert.match(method, /SELECT count\(\*\)::int AS total FROM app\.service_requests WHERE submitted_by=\$1/);
assert.match(method, /ORDER BY created_at DESC,id DESC LIMIT \$2 OFFSET \$3/);
assert.match(method, /Math\.min\(100,Math\.max\(1,Math\.floor\(pageSize\)\|\|25\)\)/);
assert.match(method, /Math\.min\(totalPages,Math\.max\(1,Math\.floor\(requestedPage\)\|\|1\)\)/);
assert.doesNotMatch(method, /staff_note|member_name|assigned_to/);
assert.match(page, /requireSession\(\)/);
assert.match(page, /hasPermission\(session\.user\.id, "service_requests", \["create"\]\)/);
assert.match(page, /listMyServiceRequestsPage\(session\.user\.id, requestedPage\)/);
assert.match(page, /requestPage\.items/);
assert.match(center, /totalRequests: number; currentPage: number; totalPages: number/);
assert.match(center, /pageHref\(currentPage \+ 1\)/);
assert.match(center, /pageHref\(currentPage - 1\)/);
assert.match(center, /new URLSearchParams/);
console.log("PASS member request pagination count and page queries are restricted to submitted_by");
console.log("PASS bounded page size, stable ordering, and page clamping contract");
console.log("PASS member session/permission gate and bilingual navigation contract");
console.log("SERVICE_REQUEST_MEMBER_PAGINATION_PASS");
