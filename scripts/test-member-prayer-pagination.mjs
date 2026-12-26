import fs from "node:fs";
import assert from "node:assert/strict";

const repository = fs.readFileSync("src/modules/care/infrastructure/repository.ts", "utf8");
const page = fs.readFileSync("src/app/member/prayer/page.tsx", "utf8");
const method = repository.split("export async function getMyPrayerRequestsPage")[1]?.split("export async function createPrayerRequest")[0] ?? "";

assert.ok(method, "member prayer pagination repository method exists");
assert.match(method, /SELECT count\(\*\)::int AS total FROM app\.prayer_requests WHERE submitted_by=\$1/);
assert.match(method, /FROM app\.prayer_requests\s+WHERE submitted_by=\$1/);
assert.match(method, /ORDER BY created_at DESC,id DESC\s+LIMIT \$2 OFFSET \$3/);
assert.match(method, /Math\.min\(100,Math\.max\(1,Math\.floor\(pageSize\)\|\|25\)\)/);
assert.match(method, /Math\.min\(totalPages,Math\.max\(1,Math\.floor\(requestedPage\)\|\|1\)\)/);
assert.doesNotMatch(method, /response_notes|assigned_to|assigned_name|member_name/);
assert.match(page, /requireSession\(\)/);
assert.match(page, /hasPermission\(session\.user\.id, "prayer_requests", \["create"\]\)/);
assert.match(page, /getMyPrayerRequestsPage\(session\.user\.id, requestedPage\)/);
assert.match(page, /requestPage\.totalPages > 1/);
assert.match(page, /rel="prev"/);
assert.match(page, /rel="next"/);
assert.match(page, /t\.previous/);
assert.match(page, /t\.next/);
console.log("PASS prayer request count and page queries are restricted to the authenticated submitter");
console.log("PASS bounded page size, stable ordering, and page clamping contract");
console.log("PASS staff-only fields excluded; member session/permission and bilingual navigation contract");
console.log("MEMBER_PRAYER_PAGINATION_PASS");
