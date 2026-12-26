import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [repository, route, workspace] = await Promise.all([
  read("../src/modules/reports/infrastructure/ministry-reports.ts"),
  read("../src/app/api/reports/ministry/route.ts"),
  read("../src/app/admin/reports/ministry/MinistryReportsWorkspace.tsx"),
]);

const reviewerPage = repository.split("export async function listMinistryMonthlyReportsPage")[1] ?? "";
assert.ok(reviewerPage, "reviewer report page query exists");
assert.match(reviewerPage, /Math\.max\(1,Math\.min\(100,Math\.floor\(requestedPageSize\)\|\|25\)\)/);
assert.match(reviewerPage, /SELECT count\(\*\)::int AS total FROM app\.ministry_monthly_reports/);
assert.match(reviewerPage, /ORDER BY r\.period_start DESC,m\.name ASC,r\.id DESC/);
assert.match(reviewerPage, /LIMIT \$1 OFFSET \$2/);
assert.match(reviewerPage, /Math\.min\(totalPages,Math\.max\(1,Math\.floor\(requestedPage\)\|\|1\)\)/);

const leaderPage = repository.split("export async function listLeaderMinistryMonthlyReportsPage")[1] ?? "";
assert.ok(leaderPage, "leader report history has a dedicated paginated query");
assert.match(leaderPage, /p\.auth_user_id=\$1/);
assert.match(leaderPage, /a\.assignment_role IN/);
assert.match(leaderPage, /p\.deleted_at IS NULL AND p\.membership_status='active' AND a\.status='active'/);
assert.match(leaderPage, /LIMIT \$2 OFFSET \$3/);
assert.match(leaderPage, /return \{reports:reports\.rows,total,page,pageSize,totalPages\}/);

const context = repository.split("export async function getLeaderMinistryReportContext")[1] ?? "";
assert.ok(context, "selected-period report and goal-trend context query exists");
assert.match(context, /canLead\(ministryId,userId\)/);
assert.match(context, /r\.period_start=\$2::date/);
assert.match(context, /r\.status IN \('submitted','approved'\)/);
assert.match(context, /position<=12/);
assert.match(context, /row_number\(\) OVER\(PARTITION BY/);

assert.match(route, /hasPermission\(session\.user\.id,"reports",\["read"\]\)/);
assert.match(route, /const reviewer=reviewers\.includes\(session\.user\.role/);
assert.match(route, /reviewer\?listMinistryMonthlyReportsPage\(safePage,25\)/);
assert.match(route, /listLeaderMinistryMonthlyReportsPage\(session\.user\.id,safePage,25\)/);
assert.match(route, /getLeaderMinistryReportContext\(session\.user\.id,ministryId,period\)/);
assert.match(route, /pagination:result\.pagination/);
assert.match(route, /"Cache-Control":"no-store"/);

assert.match(workspace, /reportPagination\?\.total\?\?reports\.length/);
assert.match(workspace, /aria-label="Ministry report pages"/);
assert.match(workspace, /aria-label="Ministry report history pages"/);
assert.match(workspace, /loadReportPage\(reportPagination\.page-1\)/);
assert.match(workspace, /loadReportPage\(reportPagination\.page\+1\)/);
assert.match(workspace, /loadLeaderContext/);
assert.match(workspace, /context=1/);
assert.match(workspace, /leaderCurrentReport/);
assert.match(workspace, /leaderGoalTrends/);
assert.doesNotMatch(workspace, /reports\.filter\(r=>r\.ministry_id===ministryId/);
assert.match(workspace, /review\(r\.id,"approve"\)/);
assert.match(workspace, /review\(r\.id,"request_revision"\)/);

console.log("PASS reviewer and ministry-leader report histories use bounded database pagination");
console.log("PASS leader current-period hydration and latest-12 goal trends are independent of history pages");
console.log("PASS server-side report permission, active assignment scope and reviewer actions remain intact");
console.log("MINISTRY_REPORT_PAGINATION_PASS");
