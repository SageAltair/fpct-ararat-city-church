import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { Pool } from "pg";

config({ path: ".env.local", quiet: true });
const localHosts = new Set(["127.0.0.1", "::1", "localhost"]);
for (const [label, raw, role] of [
  ["app", process.env.DATABASE_URL, "fpct_local_app"],
  ["migration", process.env.DATABASE_MIGRATION_URL, "fpct_local_migrator"],
]) {
  if (!raw) throw new Error(`${label} database URL is missing.`);
  const url = new URL(raw);
  if (!localHosts.has(url.hostname) || url.pathname !== "/fpct_ararat_city_church_local" || decodeURIComponent(url.username) !== role) {
    throw new Error(`Refusing ministry activity pagination QA: ${label} connection is not the approved local database role.`);
  }
}

const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const migrationPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { databasePool } = await import("../src/lib/auth/index.ts");
const { getMinistryDetails } = await import("../src/modules/ministries/infrastructure/repository.ts");
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-MINISTRY-ACTIVITY-PAGINATION-${suffix}`;
const ministryIds = [];
const activityIds = [];
const cleanupFailures = [];

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    migrationPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  for (const name of ["Primary", "Other"]) {
    const ministry = await migrationPool.query(
      "INSERT INTO app.ministries(name,status) VALUES($1,'active') RETURNING id",
      [`${prefix} ${name}`],
    );
    ministryIds.push(ministry.rows[0].id);
  }
  const createdAt = "2999-01-01T12:00:00.000Z";
  for (let index = 0; index < 50; index += 1) {
    const ministryIndex = index < 45 ? 0 : 1;
    const localIndex = ministryIndex === 0 ? index : index - 45;
    const status = localIndex < 15 ? "completed" : localIndex < 30 ? "planned" : "cancelled";
    const inserted = await migrationPool.query(
      `INSERT INTO app.ministry_activities
        (ministry_id,title,activity_type,activity_date,location,description,attendance_count,outcome,status,created_at)
       VALUES($1,$2,'meeting','2999-01-01','Local pagination fixture','Synthetic activity details',$3,'Synthetic outcome',$4,$5::timestamptz)
       RETURNING id`,
      [ministryIds[ministryIndex], `${prefix} ${String(index).padStart(3, "0")}`, status === "completed" ? 2 : 0, status, createdAt],
    );
    activityIds.push(inserted.rows[0].id);
  }

  const pageOne = await getMinistryDetails(ministryIds[0], 1);
  const pageTwo = await getMinistryDetails(ministryIds[0], 2);
  const pageThree = await getMinistryDetails(ministryIds[0], 3);
  assert.equal(pageOne.activityPagination.total, 45);
  assert.equal(pageOne.activityPagination.page, 1);
  assert.equal(pageOne.activityPagination.pageSize, 20);
  assert.equal(pageOne.activities.length, 20);
  assert.equal(pageTwo.activityPagination.page, 2);
  assert.equal(pageTwo.activities.length, 20);
  assert.equal(pageThree.activityPagination.page, 3);
  assert.equal(pageThree.activities.length, 5);
  const allActivities = [...pageOne.activities, ...pageTwo.activities, ...pageThree.activities];
  const ids = allActivities.map((activity) => activity.id);
  assert.equal(new Set(ids).size, 45, "ministry activity pages must not overlap");
  assert.deepEqual(new Set(ids), new Set(activityIds.slice(0, 45)), "all primary-ministry activities must appear exactly once");
  for (let index = 1; index < allActivities.length; index += 1) {
    assert.ok(allActivities[index - 1].id.localeCompare(allActivities[index].id) > 0, "equal activity date/creation time must use descending ID tie-break order");
  }
  assert.equal(pageOne.summary.activity_count, 45);
  assert.equal(pageOne.summary.completed_activities, 15);
  assert.equal(pageOne.summary.total_checkins, 30, "completed activities without attendance sessions retain their recorded attendance count");

  const otherMinistry = await getMinistryDetails(ministryIds[1], 1);
  assert.equal(otherMinistry.activityPagination.total, 5, "activity history must be scoped to the requested ministry");
  assert.ok(otherMinistry.activities.every((activity) => activityIds.slice(45).includes(activity.id)));
  const clamped = await getMinistryDetails(ministryIds[0], 999);
  assert.equal(clamped.activityPagination.page, 3);
  const defaulted = await getMinistryDetails(ministryIds[0], 0);
  assert.equal(defaulted.activityPagination.page, 1);
  const empty = await getMinistryDetails("00000000-0000-4000-8000-000000000000", 999);
  assert.equal(empty.activityPagination.total, 0);
  assert.equal(empty.activityPagination.page, 1);
  assert.equal(empty.activities.length, 0);

  console.log("MINISTRY_ACTIVITY_DATABASE_PAGINATION_PASS: three-page history, no overlap, ministry isolation, deterministic order, summary aggregates and page bounds");
} catch (error) {
  console.error("MINISTRY_ACTIVITY_PAGINATION_DB_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (activityIds.length) {
    try { await migrationPool.query("DELETE FROM app.ministry_activities WHERE id=ANY($1::uuid[])", [activityIds]); }
    catch (error) { cleanupFailures.push("ministry activity cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (ministryIds.length) {
    try { await migrationPool.query("DELETE FROM app.ministries WHERE id=ANY($1::uuid[])", [ministryIds]); }
    catch (error) { cleanupFailures.push("ministry cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  try {
    const leftovers = await migrationPool.query(
      "SELECT (SELECT count(*) FROM app.ministries WHERE id=ANY($1::uuid[]))::int AS ministries,(SELECT count(*) FROM app.ministry_activities WHERE id=ANY($2::uuid[]))::int AS activities",
      [ministryIds, activityIds],
    );
    if (Object.values(leftovers.rows[0]).some((value) => Number(value) !== 0)) cleanupFailures.push("ministry activity fixture cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("MINISTRY_ACTIVITY_PAGINATION_DB_CLEANUP_PASS: two temporary ministries and 50 activities removed and verified");
  } catch (error) { cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error))); }
  await appPool.end();
  await migrationPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("MINISTRY_ACTIVITY_PAGINATION_DB_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
