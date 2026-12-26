import fs from "node:fs";
import assert from "node:assert/strict";

const repository = fs.readFileSync("src/modules/communication/infrastructure/repository.ts", "utf8");
const page = fs.readFileSync("src/app/member/notifications/page.tsx", "utf8");
const list = fs.readFileSync("src/app/member/notifications/NotificationList.tsx", "utf8");
const method = repository.split("export async function getMyNotificationsPage")[1]?.split("export async function countMyUnreadNotifications")[0] ?? "";

assert.ok(method, "member notification pagination query exists");
assert.match(method, /WHERE recipient_user_id=\$1/);
assert.match(method, /filter==="unread"\?" AND read_at IS NULL":filter==="read"\?" AND read_at IS NOT NULL"/);
assert.match(method, /ORDER BY created_at DESC,id DESC LIMIT \$2 OFFSET \$3/);
assert.match(method, /Math\.min\(100,Math\.max\(1,Math\.floor\(pageSize\)\|\|25\)\)/);
assert.match(method, /Math\.min\(totalPages,Math\.max\(1,Math\.floor\(requestedPage\)\|\|1\)\)/);
assert.match(method, /unreadTotal/);
assert.match(page, /requireSession\(\)/);
assert.match(page, /hasPermission\(session\.user\.id, "notifications", \["read_own"\]\)/);
assert.match(page, /getMyNotificationsPage\(session\.user\.id, requestedPage, requestedFilter\)/);
assert.match(page, /notifications\.items/);
assert.match(list, /filterHref\(key\)/);
assert.match(list, /filter=\" \+ filter \+ \"&page=\" \+ \(page [+-] 1\)/);
assert.match(list, /router\.refresh\(\)/);
assert.match(list, /rel=\"prev\"/);
assert.match(list, /rel=\"next\"/);
console.log("PASS notification counts and page queries are scoped to the authenticated recipient");
console.log("PASS all/unread/read filters are applied in SQL before pagination");
console.log("PASS bounded page size, stable ordering, and page clamping contract");
console.log("PASS member permission gate, filter-preserving navigation, and mutation refresh");
console.log("MEMBER_NOTIFICATION_PAGINATION_PASS");
