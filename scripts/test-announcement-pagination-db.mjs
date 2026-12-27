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
    throw new Error(`Refusing announcement pagination QA: ${label} connection is not the approved local database role.`);
  }
}

const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const migrationPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { databasePool } = await import("../src/lib/auth/index.ts");
const { listAnnouncementsPage } = await import("../src/modules/communication/infrastructure/repository.ts");
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-ANNOUNCEMENT-PAGINATION-${suffix}`;
const announcementIds = [];
const cleanupFailures = [];

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    migrationPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const baseline = await appPool.query(`
    SELECT count(*)::int AS all_total,
      count(*) FILTER (WHERE status='published' AND (publish_at IS NULL OR publish_at<=now()) AND (expires_at IS NULL OR expires_at>now()))::int AS public_total
    FROM app.announcements
  `);
  const createdAt = "2999-01-01T12:00:00.000Z";
  for (let index = 0; index < 60; index += 1) {
    const status = index < 20 ? "published" : index < 40 ? "draft" : index < 50 ? "archived" : "published";
    const publishAt = status === "published" ? "2020-01-01T00:00:00.000Z" : null;
    const expiresAt = index >= 50 ? "2020-01-02T00:00:00.000Z" : null;
    const inserted = await migrationPool.query(
      `INSERT INTO app.announcements(announcement_number,title,body,status,publish_at,expires_at,created_at)
       VALUES($1,$2,'Synthetic local announcement body for pagination verification.',$3,$4::timestamptz,$5::timestamptz,$6::timestamptz) RETURNING id`,
      [`${prefix}-${String(index).padStart(3, "0")}`, `${prefix} ${String(index).padStart(3, "0")}`, status, publishAt, expiresAt, createdAt],
    );
    announcementIds.push(inserted.rows[0].id);
  }

  const allPageOne = await listAnnouncementsPage(true, 1, 25);
  const allPageTwo = await listAnnouncementsPage(true, 2, 25);
  const allPageThree = await listAnnouncementsPage(true, 3, 25);
  assert.equal(allPageOne.total, baseline.rows[0].all_total + 60);
  assert.equal(allPageOne.page, 1);
  assert.equal(allPageOne.pageSize, 25);
  assert.equal(allPageOne.items.length, 25);
  assert.equal(allPageTwo.items.length, 25);
  assert.equal(allPageThree.page, 3);
  assert.equal(allPageThree.items.length, Math.min(25, allPageOne.total - 50));

  const allItems = [];
  for (let page = 1; page <= allPageOne.totalPages; page += 1) allItems.push(...(await listAnnouncementsPage(true, page, 25)).items);
  assert.equal(allItems.length, allPageOne.total);
  assert.equal(new Set(allItems.map((item) => item.id)).size, allItems.length, "announcement pages must not overlap");
  const allFixtures = allItems.filter((item) => announcementIds.includes(item.id));
  assert.equal(allFixtures.length, 60, "draft, archived, active and expired fixtures must appear in admin history");
  assert.ok(allFixtures.every((item) => item.title.startsWith(prefix)));

  const publicPageOne = await listAnnouncementsPage(false, 1, 25);
  assert.equal(publicPageOne.total, baseline.rows[0].public_total + 20, "public list must exclude drafts, archived and expired announcements");
  assert.ok(publicPageOne.items.every((item) => item.status === "published"));
  const publicItems = [];
  for (let page = 1; page <= publicPageOne.totalPages; page += 1) publicItems.push(...(await listAnnouncementsPage(false, page, 25)).items);
  assert.equal(publicItems.length, publicPageOne.total);
  assert.equal(publicItems.filter((item) => announcementIds.includes(item.id)).length, 20);
  assert.ok(publicItems.every((item) => !announcementIds.slice(20, 60).includes(item.id)), "public announcements must not expose draft, archived or expired fixtures");

  const clamped = await listAnnouncementsPage(true, 999, 25);
  assert.equal(clamped.page, clamped.totalPages);
  const sizeBounded = await listAnnouncementsPage(true, 1, 500);
  assert.equal(sizeBounded.pageSize, 100);
  assert.ok(sizeBounded.items.length <= 100);
  const empty = await listAnnouncementsPage(true, 999, 25);
  assert.equal(empty.page, empty.totalPages);
  console.log("ANNOUNCEMENT_DATABASE_PAGINATION_PASS: admin history, public eligibility, draft/archive/expiry exclusion, full traversal, ordering and bounds");
} catch (error) {
  console.error("ANNOUNCEMENT_PAGINATION_DB_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (announcementIds.length) {
    try { await migrationPool.query("DELETE FROM app.announcement_ministry_targets WHERE announcement_id=ANY($1::uuid[])", [announcementIds]); }
    catch (error) { cleanupFailures.push("announcement target cleanup: " + (error instanceof Error ? error.message : String(error))); }
    try { await migrationPool.query("DELETE FROM app.announcements WHERE id=ANY($1::uuid[])", [announcementIds]); }
    catch (error) { cleanupFailures.push("announcement cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  try {
    const remaining = await migrationPool.query("SELECT count(*)::int AS total FROM app.announcements WHERE announcement_number LIKE $1", [`${prefix}-%`]);
    if (remaining.rows[0].total !== 0) cleanupFailures.push(`announcement cleanup left ${remaining.rows[0].total} records`);
    else console.log(`ANNOUNCEMENT_PAGINATION_DB_CLEANUP_PASS: ${announcementIds.length} temporary announcements removed and verified`);
  } catch (error) { cleanupFailures.push("announcement cleanup verification: " + (error instanceof Error ? error.message : String(error))); }
  await appPool.end();
  await migrationPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("ANNOUNCEMENT_PAGINATION_DB_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
