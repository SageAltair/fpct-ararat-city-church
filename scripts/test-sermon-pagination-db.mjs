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
    throw new Error(`Refusing sermon pagination QA: ${label} connection is not the approved local database role.`);
  }
}

const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const migrationPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { databasePool } = await import("../src/lib/auth/index.ts");
const { listSermonsPage } = await import("../src/modules/sermons/infrastructure/repository.ts");
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-SERMON-PAGINATION-${suffix}`;
const cleanupFailures = [];
let insertedCount = 0;

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    migrationPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const baseline = await appPool.query(
    "SELECT count(*)::int AS total, count(*) FILTER (WHERE status='published')::int AS published_total FROM app.sermons",
  );
  const before = baseline.rows[0];
  const fixtureIds = [];
  for (let index = 0; index < 60; index += 1) {
    const sermonDate = new Date(Date.UTC(2999, 0, 1 + Math.floor(index / 6))).toISOString().slice(0, 10);
    const createdAt = new Date(Date.UTC(2999, 0, 1 + Math.floor(index / 6), 12, 0, 0)).toISOString();
    const status = index < 20 ? "published" : index < 55 ? "draft" : "archived";
    const inserted = await migrationPool.query(
      `INSERT INTO app.sermons (sermon_number,title,preacher,sermon_date,language,status,published_at,created_at)
       VALUES ($1,$2,'Pagination QA',$3::date,'en',$4,CASE WHEN $4='published' THEN $5::timestamptz ELSE NULL END,$5::timestamptz)
       RETURNING id`,
      [
        `${prefix}-${String(index).padStart(3, "0")}`,
        `${prefix} ${String(index).padStart(3, "0")}`,
        sermonDate,
        status,
        createdAt,
      ],
    );
    fixtureIds.push(inserted.rows[0].id);
    insertedCount += 1;
  }

  const pageOne = await listSermonsPage(1, 24);
  const pageTwo = await listSermonsPage(2, 24);
  const pageThree = await listSermonsPage(3, 24);
  assert.equal(pageOne.total, before.total + 60);
  assert.equal(pageOne.publishedTotal, before.published_total + 20);
  assert.equal(pageOne.page, 1);
  assert.equal(pageOne.pageSize, 24);
  assert.equal(pageOne.sermons.length, 24);
  assert.equal(pageTwo.page, 2);
  assert.equal(pageTwo.sermons.length, 24);
  assert.equal(pageThree.page, 3);
  assert.equal(pageThree.sermons.length, Math.min(24, pageOne.total - 48));

  const firstThreePages = [...pageOne.sermons, ...pageTwo.sermons, ...pageThree.sermons];
  const ids = firstThreePages.map((sermon) => sermon.id);
  assert.equal(new Set(ids).size, firstThreePages.length, "sermon pages must not overlap");
  assert.equal(ids.filter((id) => fixtureIds.includes(id)).length, 60, "the first 60 rows must contain every future-dated fixture");
  assert.ok(firstThreePages.slice(0, 60).every((sermon) => sermon.title.startsWith(prefix)));
  for (let index = 1; index < 60; index += 1) {
    const previous = firstThreePages[index - 1];
    const current = firstThreePages[index];
    const previousDate = previous.sermon_date;
    const currentDate = current.sermon_date;
    assert.ok(previousDate >= currentDate, "sermons must remain newest-sermon-date first");
    if (previousDate === currentDate) {
      const previousCreated = new Date(previous.created_at).getTime();
      const currentCreated = new Date(current.created_at).getTime();
      assert.ok(previousCreated >= currentCreated, "same-date sermons must remain newest-created first");
      if (previousCreated === currentCreated) assert.ok(previous.id.localeCompare(current.id) > 0, "equal date/time rows must use descending ID tie-break order");
    }
  }

  const clamped = await listSermonsPage(999, 24);
  assert.equal(clamped.page, clamped.totalPages);
  const sizeBounded = await listSermonsPage(1, 500);
  assert.equal(sizeBounded.pageSize, 100);
  assert.ok(sizeBounded.sermons.length <= 100);
  const defaulted = await listSermonsPage(0, 0);
  assert.equal(defaulted.page, 1);
  assert.equal(defaulted.pageSize, 24);

  console.log("SERMON_DATABASE_PAGINATION_PASS: publication totals, three-page traversal, no overlap, date/time/ID ordering, clamping and page-size bounds");
} catch (error) {
  console.error("SERMON_PAGINATION_DB_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  try {
    await migrationPool.query("DELETE FROM app.sermons WHERE sermon_number LIKE $1", [`${prefix}-%`]);
    const remaining = await migrationPool.query("SELECT count(*)::int AS total FROM app.sermons WHERE sermon_number LIKE $1", [`${prefix}-%`]);
    if (remaining.rows[0].total !== 0) cleanupFailures.push(`sermon fixture cleanup left ${remaining.rows[0].total} records`);
    else console.log(`SERMON_PAGINATION_DB_CLEANUP_PASS: ${insertedCount} temporary sermon records removed and verified`);
  } catch (error) {
    cleanupFailures.push("sermon fixture cleanup: " + (error instanceof Error ? error.message : String(error)));
  }
  await appPool.end();
  await migrationPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("SERMON_PAGINATION_DB_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
