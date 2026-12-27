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
    throw new Error(`Refusing visitor pagination QA: ${label} connection is not the approved local database role.`);
  }
}

const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const migrationPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { databasePool } = await import("../src/lib/auth/index.ts");
const { listVisitorsPage } = await import("../src/modules/visitors/infrastructure/repository.ts");
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-VISITOR-PAGINATION-${suffix}`;
const cleanupFailures = [];
let insertedCount = 0;

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    migrationPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const baseline = await appPool.query(`
    SELECT
      count(*) FILTER (WHERE archived_at IS NULL)::int AS active,
      count(*) FILTER (WHERE archived_at IS NOT NULL AND status='archived')::int AS archived,
      count(*) FILTER (WHERE archived_at IS NULL AND next_follow_up_at IS NOT NULL
        AND next_follow_up_at <= (now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date
        AND status NOT IN ('converted','archived'))::int AS due
    FROM app.visitors
  `);
  const before = baseline.rows[0];

  for (let index = 0; index < 65; index += 1) {
    const archived = index >= 60;
    const status = archived ? "archived" : index < 20 ? "new" : index < 35 ? "contacted" : "connected";
    const visitDate = new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10);
    const inserted = await migrationPool.query(
      `INSERT INTO app.visitors
        (visitor_number,first_name,last_name,phone_number,visit_date,first_visit,source,status,preferred_locale,consent_to_contact,next_follow_up_at,archived_at)
       VALUES ($1,'Pagination QA',$2,$3,$4::date,true,'other',$5,'en',false,$6::date,$7::timestamptz)
       RETURNING id`,
      [
        `${prefix}-${String(index).padStart(3, "0")}`,
        `${prefix}-${String(index).padStart(3, "0")}`,
        `+255QA${suffix.slice(0, 8)}${String(index).padStart(2, "0")}`,
        visitDate,
        status,
        archived || index >= 50 ? null : "1900-01-01",
        archived ? new Date().toISOString() : null,
      ],
    );
    assert.equal(inserted.rowCount, 1);
    insertedCount += 1;
  }

  const search = prefix.toLowerCase();
  const pageOne = await listVisitorsPage(search, "all", "all", 1, 10);
  const pageTwo = await listVisitorsPage(search, "all", "all", 2, 10);
  assert.equal(pageOne.total, 60, "active search count must exclude archived fixtures");
  assert.equal(pageOne.dueTotal, before.due + 50, "global due count must include only non-converted active fixtures");
  assert.equal(pageOne.page, 1);
  assert.equal(pageOne.pageSize, 10);
  assert.equal(pageOne.visitors.length, 10);
  assert.equal(pageTwo.page, 2);
  assert.equal(pageTwo.visitors.length, 10);
  const firstTwoIds = [...pageOne.visitors, ...pageTwo.visitors].map((visitor) => visitor.id);
  assert.equal(new Set(firstTwoIds).size, 20, "visitor pages must not overlap");

  const allPages = [];
  for (let page = 1; page <= pageOne.totalPages; page += 1) {
    const result = await listVisitorsPage(search, "all", "all", page, 10);
    allPages.push(...result.visitors);
  }
  const allIds = allPages.map((visitor) => visitor.id);
  assert.equal(allPages.length, 60);
  assert.equal(new Set(allIds).size, 60, "all visitor pages must contain unique rows");
  assert.ok(allPages.every((visitor) => visitor.last_name.toLowerCase().startsWith(search)), "search pages must contain only matching fixtures");
  assert.ok(allPages.slice(0, 50).every((visitor) => visitor.status !== "converted"), "due non-converted visitors must sort before converted records");
  assert.ok(allPages.slice(50).every((visitor) => visitor.next_follow_up_at === null), "visitors without a scheduled follow-up must follow due records");

  const due = await listVisitorsPage(search, "all", "due", 1, 100);
  assert.equal(due.total, 50, "due filter must exclude visitors without a due follow-up and archived records");
  assert.equal(due.visitors.length, 50);
  const newVisitors = await listVisitorsPage(search, "new", "all", 1, 100);
  assert.equal(newVisitors.total, 20, "status filter must apply before pagination");
  const archived = await listVisitorsPage(search, "archived", "all", 1, 100);
  assert.equal(archived.total, 5, "archived filter must return archived fixtures only");
  assert.ok(archived.visitors.every((visitor) => visitor.status === "archived"));

  const clamped = await listVisitorsPage(search, "all", "all", 999, 10);
  assert.equal(clamped.page, 6, "requested page must clamp to final page");
  const sizeBounded = await listVisitorsPage(search, "all", "all", 1, 500);
  assert.equal(sizeBounded.pageSize, 100, "visitor page size must enforce the hard maximum");
  assert.equal(sizeBounded.visitors.length, 60);
  const defaulted = await listVisitorsPage(search, "all", "all", 0, 0);
  assert.equal(defaulted.page, 1);
  assert.equal(defaulted.pageSize, 25);
  const empty = await listVisitorsPage(`${search}-missing`, "all", "all", 999, 25);
  assert.equal(empty.total, 0);
  assert.equal(empty.page, 1);
  assert.equal(empty.visitors.length, 0);

  console.log("VISITOR_DATABASE_PAGINATION_PASS: full six-page traversal, unique rows, search/status/due/archive filters, counts, ordering and page bounds");
} catch (error) {
  console.error("VISITOR_PAGINATION_DB_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  try {
    await migrationPool.query("DELETE FROM app.visitors WHERE visitor_number LIKE $1", [`${prefix}-%`]);
    const remaining = await migrationPool.query("SELECT count(*)::int AS total FROM app.visitors WHERE visitor_number LIKE $1", [`${prefix}-%`]);
    if (remaining.rows[0].total !== 0) cleanupFailures.push(`visitor fixture cleanup left ${remaining.rows[0].total} records`);
    else console.log(`VISITOR_PAGINATION_DB_CLEANUP_PASS: ${insertedCount} temporary visitor rows removed and verified`);
  } catch (error) {
    cleanupFailures.push("visitor fixture cleanup: " + (error instanceof Error ? error.message : String(error)));
  }
  await appPool.end();
  await migrationPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("VISITOR_PAGINATION_DB_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
