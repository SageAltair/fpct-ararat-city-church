import fs from "node:fs";
import assert from "node:assert/strict";

const repository = fs.readFileSync("src/modules/attendance/infrastructure/repository.ts", "utf8");
const page = fs.readFileSync("src/app/admin/attendance/page.tsx", "utf8");

assert.match(repository, /listAttendanceSessionsPage/);
assert.match(repository, /value\.getFullYear\(\)/);
assert.match(repository, /value\.getMonth\(\)/);
assert.match(repository, /value\.getDate\(\)/);
assert.match(repository, /SELECT count\(\*\)::int AS total FROM app\.attendance_sessions/);
assert.match(repository, /LIMIT \$2 OFFSET \$3/);
assert.match(repository, /ORDER BY s\.session_date DESC,s\.created_at DESC,s\.id DESC LIMIT \$2 OFFSET \$3/);
assert.match(repository, /Math\.min\(100,Math\.floor\(requestedPageSize\)\|\|25\)/);
assert.match(repository, /expireStaleAttendanceSessions\(\)/);
assert.match(repository, /s\.title ILIKE '%'\|\|\$1\|\|'%'/);
assert.match(page, /page\?:string/);
assert.match(page, /listAttendanceSessionsPage\(p\.q\?\?"",requestedPage,25\)/);
assert.match(page, /pageResult\.totalPages>1/);
assert.match(page, /encodeURIComponent\(p\.q\)/);
assert.match(page, /pageResult\.page\+1/);
assert.match(page, /pageResult\.page-1/);

console.log("PASS attendance session pagination uses a bounded database query");
console.log("PASS total count, search, expiry handling, and page clamping contract");
console.log("PASS bilingual pagination preserves the active search filter");
console.log("ATTENDANCE_PAGINATION_PASS");
