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
    throw new Error(`Refusing admin event pagination QA: ${label} connection is not the approved local database role.`);
  }
}

const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const migrationPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { databasePool } = await import("../src/lib/auth/index.ts");
const { listAdminEventPages } = await import("../src/modules/events/infrastructure/repository.ts");
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-EVENT-PAGINATION-${suffix}`;
const eventIds = [];
const cleanupFailures = [];
let upcomingRegistrationEventId = null;
let pastRegistrationEventId = null;

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    migrationPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const baseline = await appPool.query(`
    SELECT (status IN ('draft','published') AND starts_at>=now()) AS is_upcoming,count(*)::int AS total
    FROM app.church_events GROUP BY 1
  `);
  const before = { upcoming: 0, past: 0 };
  for (const row of baseline.rows) if (row.is_upcoming) before.upcoming = row.total; else before.past = row.total;

  const startsAt = "2999-01-01T12:00:00.000Z";
  const createdAt = "2999-01-01T12:00:00.000Z";
  for (let index = 0; index < 60; index += 1) {
    const isUpcoming = index < 25;
    const status = isUpcoming ? (index % 2 === 0 ? "published" : "draft") : index < 55 ? "completed" : "cancelled";
    const inserted = await migrationPool.query(
      `INSERT INTO app.church_events(event_number,title,event_type,starts_at,status,created_at)
       VALUES($1,$2,'general',$3::timestamptz,$4,$5::timestamptz) RETURNING id`,
      [`${prefix}-${String(index).padStart(3, "0")}`, `${prefix} ${String(index).padStart(3, "0")}`, startsAt, status, createdAt],
    );
    eventIds.push(inserted.rows[0].id);
    if (index === 0) upcomingRegistrationEventId = inserted.rows[0].id;
    if (index === 25) pastRegistrationEventId = inserted.rows[0].id;
  }

  await migrationPool.query(
    `INSERT INTO app.event_registrations(event_id,attendee_name,status)
     VALUES($1,'QA Attendee One','registered'),($1,'QA Attendee Two','attended'),($1,'QA Attendee Cancelled','cancelled'),($2,'QA Past Attendee','registered')`,
    [upcomingRegistrationEventId, pastRegistrationEventId],
  );

  const pageOne = await listAdminEventPages(1, 1);
  const pageTwo = await listAdminEventPages(2, 2);
  const pageThree = await listAdminEventPages(3, 3);
  const pageFour = await listAdminEventPages(3, 4);
  assert.equal(pageOne.upcoming.total, before.upcoming + 25);
  assert.equal(pageOne.past.total, before.past + 35);
  assert.equal(pageOne.upcoming.pageSize, 10);
  assert.equal(pageOne.upcoming.items.length, 10);
  assert.equal(pageOne.past.items.length, 10);
  assert.equal(pageTwo.upcoming.page, 2);
  assert.equal(pageTwo.past.page, 2);
  assert.equal(pageThree.upcoming.page, 3);
  assert.equal(pageThree.past.page, 3);
  assert.equal(pageThree.upcoming.items.length, Math.min(10, pageOne.upcoming.total - 20));
  assert.equal(pageThree.past.items.length, Math.min(10, pageOne.past.total - 20));
  assert.equal(pageFour.past.page, 4);
  assert.equal(pageFour.past.items.length, Math.min(10, pageOne.past.total - 30));

  const upcomingItems = [...pageOne.upcoming.items, ...pageTwo.upcoming.items, ...pageThree.upcoming.items];
  const pastItems = [...pageOne.past.items, ...pageTwo.past.items, ...pageThree.past.items, ...pageFour.past.items];
  const upcomingIds = upcomingItems.map((event) => event.id);
  const pastIds = pastItems.map((event) => event.id);
  assert.equal(new Set(upcomingIds).size, upcomingIds.length, "upcoming event pages must not overlap");
  assert.equal(new Set(pastIds).size, pastIds.length, "past event pages must not overlap");
  assert.equal(upcomingIds.filter((id) => eventIds.includes(id)).length, 25);
  assert.equal(pastIds.filter((id) => eventIds.includes(id)).length, 35);
  assert.ok(upcomingItems.slice(0, 25).every((event) => event.status === "draft" || event.status === "published"));
  assert.ok(pastItems.slice(0, 35).every((event) => event.status === "completed" || event.status === "cancelled"));
  for (const items of [upcomingItems.slice(0, 25), pastItems.slice(0, 35)]) {
    for (let index = 1; index < items.length; index += 1) {
      assert.ok(items[index - 1].id.localeCompare(items[index].id) > 0, "equal starts_at/created_at rows must use descending ID order");
    }
  }
  assert.equal(upcomingItems.find((event) => event.id === upcomingRegistrationEventId)?.registration_count, 2, "cancelled registrations must not count toward event totals");
  assert.equal(pastItems.find((event) => event.id === pastRegistrationEventId)?.registration_count, 1);

  const clamped = await listAdminEventPages(999, 999);
  assert.equal(clamped.upcoming.page, clamped.upcoming.totalPages);
  assert.equal(clamped.past.page, clamped.past.totalPages);

  console.log("ADMIN_EVENT_DATABASE_PAGINATION_PASS: independent upcoming/past pages, classification, full totals, no overlap, ID tie-break ordering, registration counts and clamping");
} catch (error) {
  console.error("ADMIN_EVENT_PAGINATION_DB_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (eventIds.length) {
    try {
      await migrationPool.query("DELETE FROM app.event_registrations WHERE event_id=ANY($1::uuid[])", [eventIds]);
      await migrationPool.query("DELETE FROM app.church_events WHERE id=ANY($1::uuid[])", [eventIds]);
      const remaining = await migrationPool.query("SELECT count(*)::int AS total FROM app.church_events WHERE event_number LIKE $1", [`${prefix}-%`]);
      if (remaining.rows[0].total !== 0) cleanupFailures.push(`event cleanup left ${remaining.rows[0].total} records`);
      else console.log(`ADMIN_EVENT_PAGINATION_DB_CLEANUP_PASS: ${eventIds.length} events and related registrations removed and verified`);
    } catch (error) {
      cleanupFailures.push("event fixture cleanup: " + (error instanceof Error ? error.message : String(error)));
    }
  }
  await appPool.end();
  await migrationPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("ADMIN_EVENT_PAGINATION_DB_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
