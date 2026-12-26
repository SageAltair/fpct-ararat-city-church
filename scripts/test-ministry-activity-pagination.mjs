import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [repository, page, workspace] = await Promise.all([
  read("../src/modules/ministries/infrastructure/repository.ts"),
  read("../src/app/admin/ministries/[id]/page.tsx"),
  read("../src/app/admin/ministries/[id]/MinistryDetail.tsx"),
]);

const details = repository.split("export async function getMinistryDetails")[1]?.split("export async function listAssignableMembers")[0] ?? "";
assert.ok(details, "ministry detail query exists");
assert.ok(details.includes("SELECT count(*)::int AS total FROM app.ministry_activities WHERE ministry_id=$1"));
assert.ok(details.includes("const activityPageSize=20"));
assert.ok(details.includes("Math.min(activityTotalPages,Math.max(1,Math.floor(requestedActivityPage)||1))"));
assert.ok(details.includes("ORDER BY a.activity_date DESC,a.created_at DESC,a.id DESC LIMIT $2 OFFSET $3"));
assert.ok(details.includes("[id,activityPageSize,(activityPage-1)*activityPageSize]"));
assert.ok(details.includes("activityPagination:{page:activityPage,pageSize:activityPageSize,total:activityTotal,totalPages:activityTotalPages}"));
assert.ok(page.includes("requireSession()"));
assert.ok(page.includes('hasPermission(s.user.id,"ministries",["read"])'));
assert.ok(page.includes("getMinistryDetails(id,requestedActivityPage)"));
assert.ok(page.includes("activityPagination={detail.activityPagination}"));
assert.ok(workspace.includes("activityPagination.totalPages>1"));
assert.ok(workspace.includes("activityPagination.page>1") && workspace.includes("activityPagination.page<activityPagination.totalPages"));
assert.ok(workspace.includes('rel="prev"') && workspace.includes('rel="next"'));
assert.ok(workspace.includes("activityPagination.total"));
assert.ok(workspace.includes("if(activityPagination.page===1)setActivities"));
assert.ok(workspace.includes("else router.push(\"/admin/ministries/\"+ministry.id)"));
console.log("PASS ministry activity history uses bounded database pagination, full count, stable ordering and page clamping");
console.log("PASS ministry session/permission checks and existing activity workflows remain wired");
console.log("MINISTRY_ACTIVITY_PAGINATION_PASS");
