import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { Pool } from "pg";
config({ path: ".env.local" });

const appUrl = new URL(process.env.DATABASE_URL ?? "");
const migrationUrl = new URL(process.env.DATABASE_MIGRATION_URL ?? "");
const localHosts = new Set(["127.0.0.1", "::1", "localhost"]);
for (const [label, url, role] of [
  ["app", appUrl, "fpct_local_app"],
  ["migration", migrationUrl, "fpct_local_migrator"],
]) {
  if (!localHosts.has(url.hostname) || url.pathname !== "/fpct_ararat_city_church_local" || decodeURIComponent(url.username) !== role) {
    throw new Error(`Refusing ministry pagination DB QA: ${label} connection is not the approved local database role.`);
  }
}

const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const migrationPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const {
  listMinistryMonthlyReportsPage,
  listLeaderMinistryMonthlyReportsPage,
  getLeaderMinistryReportContext,
} = await import("../src/modules/reports/infrastructure/ministry-reports.ts");

const ctx = await auth.$context;
const suffix = randomUUID();
let userId = null;
let leaderMemberId = null;
let leaderMinistryId = null;
let unrelatedMinistryId = null;
const reportIds = [];
let cleanupFailures = [];

const periodAt = (year, month) => {
  const start = new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10);
  const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  return { start, end };
};

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    migrationPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const baseline = await appPool.query("SELECT count(*)::int AS total, max(period_start) AS latest FROM app.ministry_monthly_reports");
  const baselineTotal = baseline.rows[0].total;
  const latestYear = baseline.rows[0].latest ? new Date(baseline.rows[0].latest).getUTCFullYear() : 2026;
  const anchorYear = Math.max(2090, latestYear + 3);
  if (anchorYear > 9995) throw new Error("Local report data is too far in the future for an isolated pagination fixture.");

  const user = await ctx.internalAdapter.createUser({
    name: "Local QA Ministry Report Leader",
    email: `qa-ministry-pagination-${suffix}@example.test`,
    emailVerified: true,
    role: "ministry_leader",
  });
  userId = user.id;

  const member = await migrationPool.query(
    "INSERT INTO app.members(member_number,auth_user_id,first_name,last_name,membership_status) VALUES($1,$2,'Pagination','QA','active') RETURNING id",
    [`QA-PAGINATION-${suffix}`, userId],
  );
  leaderMemberId = member.rows[0].id;

  const leaderMinistry = await migrationPool.query(
    "INSERT INTO app.ministries(name,description,status) VALUES($1,'Temporary local pagination QA fixture','active') RETURNING id",
    [`QA Pagination Leader ${suffix}`],
  );
  leaderMinistryId = leaderMinistry.rows[0].id;

  const unrelatedMinistry = await migrationPool.query(
    "INSERT INTO app.ministries(name,description,status) VALUES($1,'Temporary local pagination scope fixture','active') RETURNING id",
    [`QA Pagination Unassigned ${suffix}`],
  );
  unrelatedMinistryId = unrelatedMinistry.rows[0].id;

  await migrationPool.query(
    "INSERT INTO app.ministry_assignments(ministry_id,member_id,assignment_role,status) VALUES($1,$2,'leader','active')",
    [leaderMinistryId, leaderMemberId],
  );

  const fixtures = [];
  for (let index = 0; index < 30; index += 1) {
    const year = anchorYear + Math.floor(index / 12);
    const month = (index % 12) + 1;
    const period = periodAt(year, month);
    const status = index % 5 === 0 ? "draft" : index % 2 === 0 ? "submitted" : "approved";
    const goals = [
      { name: "Attendance", unit: "people", target: 100, actual: 35 + index },
      { name: "Serving", unit: "volunteers", target: 20, actual: 5 + Math.floor(index / 2) },
    ];
    fixtures.push({
      ministryId: leaderMinistryId,
      period,
      status,
      goals,
    });
  }
  for (let index = 0; index < 5; index += 1) {
    const period = periodAt(anchorYear + 3, index + 1);
    fixtures.push({
      ministryId: unrelatedMinistryId,
      period,
      status: "submitted",
      goals: [{ name: "Unassigned ministry goal", unit: "people", target: 10, actual: index }],
    });
  }

  for (const fixture of fixtures) {
    const inserted = await migrationPool.query(
      "INSERT INTO app.ministry_monthly_reports(ministry_id,period_start,period_end,submitted_by,status,goals,highlights) VALUES($1,$2::date,$3::date,$4,$5,$6::jsonb,'Local pagination fixture') RETURNING id",
      [fixture.ministryId, fixture.period.start, fixture.period.end, userId, fixture.status, JSON.stringify(fixture.goals)],
    );
    reportIds.push(inserted.rows[0].id);
  }

  const reviewerPageOne = await listMinistryMonthlyReportsPage(1, 10);
  const reviewerPageTwo = await listMinistryMonthlyReportsPage(2, 10);
  assert.equal(reviewerPageOne.total, baselineTotal + 35, "reviewer count must include all fixture reports plus the untouched baseline");
  assert.equal(reviewerPageOne.page, 1);
  assert.equal(reviewerPageOne.pageSize, 10);
  assert.equal(reviewerPageOne.reports.length, 10);
  assert.equal(reviewerPageTwo.page, 2);
  assert.equal(reviewerPageTwo.reports.length, 10);
  const reviewerIds = [...reviewerPageOne.reports, ...reviewerPageTwo.reports].map((report) => report.id);
  assert.equal(new Set(reviewerIds).size, 20, "reviewer pages must not overlap");
  const reviewerFixtureRows = reviewerIds.filter((id) => reportIds.includes(id));
  assert.equal(reviewerFixtureRows.length, 20, "future-dated fixture rows must occupy the first two reviewer pages");
  const reviewerDates = [...reviewerPageOne.reports, ...reviewerPageTwo.reports].map((report) => new Date(report.period_start).getTime());
  assert.ok(reviewerDates.every((value, index) => index === 0 || reviewerDates[index - 1] >= value), "reviewer pages must preserve descending period ordering");

  const reviewerClamped = await listMinistryMonthlyReportsPage(999999, 10);
  assert.equal(reviewerClamped.page, reviewerClamped.totalPages, "reviewer requested pages must clamp to the last page");
  const reviewerSizeBounded = await listMinistryMonthlyReportsPage(1, 500);
  assert.equal(reviewerSizeBounded.pageSize, 100, "reviewer page size must enforce the hard maximum");
  const reviewerDefaulted = await listMinistryMonthlyReportsPage(0, 0);
  assert.equal(reviewerDefaulted.page, 1);
  assert.equal(reviewerDefaulted.pageSize, 25);

  const leaderPageOne = await listLeaderMinistryMonthlyReportsPage(userId, 1, 10);
  const leaderPageTwo = await listLeaderMinistryMonthlyReportsPage(userId, 2, 10);
  assert.equal(leaderPageOne.total, 30, "leader history must count only the assigned ministry's reports");
  assert.equal(leaderPageOne.reports.length, 10);
  assert.equal(leaderPageTwo.reports.length, 10);
  const leaderIds = [...leaderPageOne.reports, ...leaderPageTwo.reports].map((report) => report.id);
  assert.equal(new Set(leaderIds).size, 20, "leader history pages must not overlap");
  assert.ok([...leaderPageOne.reports, ...leaderPageTwo.reports].every((report) => report.ministry_id === leaderMinistryId), "leader history must exclude the unassigned ministry");
  assert.ok(leaderIds.every((id) => reportIds.includes(id)), "leader history must contain only its fixture reports");
  const leaderClamped = await listLeaderMinistryMonthlyReportsPage(userId, 999, 10);
  assert.equal(leaderClamped.page, 3, "leader history must clamp to the final page");
  assert.equal(leaderClamped.total, 30);
  const leaderSizeBounded = await listLeaderMinistryMonthlyReportsPage(userId, 1, 500);
  assert.equal(leaderSizeBounded.pageSize, 100);

  const selectedPeriod = periodAt(anchorYear + 2, 6).start.slice(0, 7);
  const context = await getLeaderMinistryReportContext(userId, leaderMinistryId, selectedPeriod);
  assert.ok(context.report, "selected-period current report must hydrate independently from history");
  assert.equal(context.report.ministry_id, leaderMinistryId);
  const currentReportDate = new Date(context.report.period_start);
  const currentReportPeriod = [currentReportDate.getFullYear(), String(currentReportDate.getMonth() + 1).padStart(2, "0"), String(currentReportDate.getDate()).padStart(2, "0")].join("-");
  assert.equal(currentReportPeriod, periodAt(anchorYear + 2, 6).start);
  assert.deepEqual(context.goalTrends.map((trend) => trend.name).sort(), ["Attendance", "Serving"]);
  assert.ok(context.goalTrends.every((trend) => trend.points.length === 12), "goal trends must retain at most the latest 12 submitted/approved points per goal");
  assert.ok(context.goalTrends.every((trend) => trend.points.every((point) => point.status === "submitted" || point.status === "approved")), "draft goals must not enter submitted goal trends");

  console.log("REVIEWER_DATABASE_PAGINATION_PASS: totals, page boundaries, no overlap, deterministic ordering, clamp and page-size bounds");
  console.log("LEADER_DATABASE_PAGINATION_PASS: active assignment scope, no cross-ministry leakage, page boundaries and clamp");
  console.log("LEADER_REPORT_CONTEXT_PASS: selected-period hydration and latest-12 submitted/approved goal trends");
} catch (error) {
  console.error("MINISTRY_REPORT_PAGINATION_DB_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (reportIds.length) {
    try {
      await migrationPool.query("DELETE FROM app.ministry_monthly_reports WHERE id=ANY($1::uuid[])", [reportIds]);
    } catch (error) {
      cleanupFailures.push("report cleanup: " + (error instanceof Error ? error.message : String(error)));
    }
  }
  if (leaderMinistryId) {
    try {
      await migrationPool.query("DELETE FROM app.ministry_assignments WHERE ministry_id=$1", [leaderMinistryId]);
    } catch (error) {
      cleanupFailures.push("assignment cleanup: " + (error instanceof Error ? error.message : String(error)));
    }
  }
  if (leaderMemberId) {
    try {
      await migrationPool.query("DELETE FROM app.members WHERE id=$1", [leaderMemberId]);
    } catch (error) {
      cleanupFailures.push("member cleanup: " + (error instanceof Error ? error.message : String(error)));
    }
  }
  for (const ministryId of [leaderMinistryId, unrelatedMinistryId].filter(Boolean)) {
    try {
      await migrationPool.query("DELETE FROM app.ministries WHERE id=$1", [ministryId]);
    } catch (error) {
      cleanupFailures.push("ministry cleanup: " + (error instanceof Error ? error.message : String(error)));
    }
  }
  if (userId) {
    try { await ctx.internalAdapter.deleteUser(userId); }
    catch (error) { cleanupFailures.push("temporary leader cleanup: " + (error instanceof Error ? error.message : String(error))); }
    try {
      const leftovers = await migrationPool.query(
        'SELECT (SELECT count(*) FROM public."user" WHERE id=$1)::int AS users, (SELECT count(*) FROM app.members WHERE auth_user_id=$1)::int AS linked_members, (SELECT count(*) FROM app.ministry_monthly_reports WHERE submitted_by=$1)::int AS reports',
        [userId],
      );
      if (leftovers.rows[0].users || leftovers.rows[0].linked_members || leftovers.rows[0].reports) {
        cleanupFailures.push("temporary leader cleanup left records: " + JSON.stringify(leftovers.rows[0]));
      }
    } catch (error) {
      cleanupFailures.push("temporary leader cleanup verification: " + (error instanceof Error ? error.message : String(error)));
    }
  }
  await appPool.end();
  await migrationPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("MINISTRY_REPORT_DB_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  } else {
    console.log("MINISTRY_REPORT_DB_CLEANUP_PASS: temporary user, member, ministries, assignments and 35 report fixtures removed");
  }
}
