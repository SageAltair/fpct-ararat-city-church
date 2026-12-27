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
    throw new Error(`Refusing media pagination QA: ${label} connection is not the approved local database role.`);
  }
}

const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const migrationPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { databasePool } = await import("../src/lib/auth/index.ts");
const { listMediaPage } = await import("../src/modules/media/infrastructure/repository.ts");
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-MEDIA-PAGINATION-${suffix}`;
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
    "SELECT count(*)::int AS total, count(*) FILTER (WHERE is_public=true)::int AS public_total FROM app.media_assets",
  );
  const before = baseline.rows[0];
  const fixtureIds = [];
  for (let index = 0; index < 60; index += 1) {
    const createdAt = new Date(Date.UTC(2999, 0, 1 + Math.floor(index / 6), 12, 0, 0)).toISOString();
    const inserted = await migrationPool.query(
      `INSERT INTO app.media_assets
        (media_number,title,description,category,media_type,file_url,mime_type,file_size_bytes,alt_text,is_public,created_at)
       VALUES ($1,$2,'Local pagination fixture','general','image',$3,'image/png',0,'QA fixture',false,$4::timestamptz)
       RETURNING id`,
      [
        `${prefix}-${String(index).padStart(3, "0")}`,
        `${prefix} ${String(index).padStart(3, "0")}`,
        `/api/media/files/${suffix}-${index}.png`,
        createdAt,
      ],
    );
    fixtureIds.push(inserted.rows[0].id);
    insertedCount += 1;
  }

  const pageOne = await listMediaPage(1, 24);
  const pageTwo = await listMediaPage(2, 24);
  const pageThree = await listMediaPage(3, 24);
  assert.equal(pageOne.total, before.total + 60);
  assert.equal(pageOne.publicTotal, before.public_total, "private fixtures must not change the public-resource total");
  assert.equal(pageOne.page, 1);
  assert.equal(pageOne.pageSize, 24);
  assert.equal(pageOne.media.length, 24);
  assert.equal(pageTwo.page, 2);
  assert.equal(pageTwo.media.length, 24);
  assert.equal(pageThree.page, 3);
  assert.equal(pageThree.media.length, Math.min(24, pageOne.total - 48));

  const firstThreePages = [...pageOne.media, ...pageTwo.media, ...pageThree.media];
  const ids = firstThreePages.map((asset) => asset.id);
  assert.equal(new Set(ids).size, firstThreePages.length, "media pages must not overlap");
  assert.equal(ids.filter((id) => fixtureIds.includes(id)).length, 60, "the first 60 rows must contain every future-dated fixture");
  assert.ok(firstThreePages.slice(0, 60).every((asset) => asset.title.startsWith(prefix)), "fixture rows must occupy the first 60 positions");
  for (let index = 1; index < 60; index += 1) {
    const previous = firstThreePages[index - 1];
    const current = firstThreePages[index];
    const previousTime = new Date(previous.created_at).getTime();
    const currentTime = new Date(current.created_at).getTime();
    assert.ok(previousTime >= currentTime, "media rows must remain newest-first across page boundaries");
    if (previousTime === currentTime) assert.ok(previous.id.localeCompare(current.id) > 0, "equal timestamps must use descending ID tie-break order");
  }

  const clamped = await listMediaPage(999, 24);
  assert.equal(clamped.page, clamped.totalPages, "requested page must clamp to the final media page");
  const sizeBounded = await listMediaPage(1, 500);
  assert.equal(sizeBounded.pageSize, 100, "media page size must enforce the hard maximum");
  assert.ok(sizeBounded.media.length <= 100);
  const defaulted = await listMediaPage(0, 0);
  assert.equal(defaulted.page, 1);
  assert.equal(defaulted.pageSize, 24);

  console.log("MEDIA_DATABASE_PAGINATION_PASS: 24-row pages, full/public totals, no overlap, stable timestamp+ID ordering, clamping and page-size bounds");
} catch (error) {
  console.error("MEDIA_PAGINATION_DB_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  try {
    await migrationPool.query("DELETE FROM app.media_assets WHERE media_number LIKE $1", [`${prefix}-%`]);
    const remaining = await migrationPool.query("SELECT count(*)::int AS total FROM app.media_assets WHERE media_number LIKE $1", [`${prefix}-%`]);
    if (remaining.rows[0].total !== 0) cleanupFailures.push(`media fixture cleanup left ${remaining.rows[0].total} records`);
    else console.log(`MEDIA_PAGINATION_DB_CLEANUP_PASS: ${insertedCount} private metadata fixtures removed and verified`);
  } catch (error) {
    cleanupFailures.push("media fixture cleanup: " + (error instanceof Error ? error.message : String(error)));
  }
  await appPool.end();
  await migrationPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("MEDIA_PAGINATION_DB_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
