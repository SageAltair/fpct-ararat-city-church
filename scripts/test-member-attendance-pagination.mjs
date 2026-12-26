import fs from "node:fs";
import assert from "node:assert/strict";

const repository = fs.readFileSync("src/modules/attendance/infrastructure/repository.ts", "utf8");
const page = fs.readFileSync("src/app/member/attendance/page.tsx", "utf8");
const method = repository.split("export async function getMemberAttendanceHistoryPage")[1]?.split("export async function getMemberAttendanceHistory(")[0] ?? "";

assert.ok(method, "member attendance pagination repository method exists");
assert.match(method, /WHERE r\.member_id=\$1 AND s\.status<>'cancelled'/);
assert.match(method, /WHERE latest\.member_id=\$1 AND s\.status<>'cancelled'/);
assert.match(method, /ORDER BY s\.session_date DESC,r\.checked_in_at DESC,r\.id DESC LIMIT \$2 OFFSET \$3/);
assert.match(method, /Math\.min\(100,Math\.max\(1,Math\.floor\(pageSize\)\|\|25\)\)/);
assert.match(method, /Math\.min\(totalPages,Math\.max\(1,Math\.floor\(requestedPage\)\|\|1\)\)/);
assert.match(method, /latestSessionDate/);
assert.match(page, /requireSession\(\)/);
assert.match(page, /hasPermission\(session\.user\.id, "attendance", \["read_own"\]\)/);
assert.match(page, /getMemberLinkedToUser\(session\.user\.id\)/);
assert.match(page, /getMemberAttendanceHistoryPage\(member\.id, requestedPage\)/);
assert.match(page, /historyPage\.total/);
assert.match(page, /historyPage\.latestSessionDate/);
assert.match(page, /rel="prev"/);
assert.match(page, /rel="next"/);
assert.match(page, /copy\.previous/);
assert.match(page, /copy\.next/);
console.log("PASS member attendance count and page queries are restricted to the linked member");
console.log("PASS bounded page size, stable ordering, clamping, and latest-attendance summary");
console.log("PASS member read_own permission gate and bilingual pagination navigation");
console.log("MEMBER_ATTENDANCE_PAGINATION_PASS");
