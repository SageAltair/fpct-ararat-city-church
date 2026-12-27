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
    throw new Error(`Refusing member event pagination QA: ${label} connection is not the approved local database role.`);
  }
}

const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const migrationPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const { getMemberEventOverview } = await import("../src/modules/events/infrastructure/member-portal.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const eventPrefix = `QA-MEMBER-EVENT-PAGINATION-${suffix}`;
const userIds = [];
const memberIds = [];
const eventIds = [];
const registrationIds = [];
const cleanupFailures = [];

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    migrationPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  for (let index = 0; index < 2; index += 1) {
    const user = await context.internalAdapter.createUser({
      name: `Local QA Event Member ${index + 1}`,
      email: `qa-member-event-${suffix}-${index}@example.test`,
      emailVerified: true,
      role: "member",
    });
    userIds.push(user.id);
    const member = await migrationPool.query(
      "INSERT INTO app.members(member_number,auth_user_id,first_name,last_name,membership_status) VALUES($1,$2,$3,'Event QA','active') RETURNING id",
      [`QA-MEMBER-EVENT-${suffix}-${index}`, user.id, `Member${index + 1}`],
    );
    memberIds.push(member.rows[0].id);
  }

  const baselineUpcoming = await appPool.query(
    "SELECT count(*)::int AS total FROM app.church_events WHERE status='published' AND starts_at>=now() AND registration_required=true",
  );
  const startsAt = "2999-01-01T12:00:00.000Z";
  const createdAt = "2999-01-01T12:00:00.000Z";
  for (let index = 0; index < 36; index += 1) {
    const included = index < 30;
    const status = included ? "published" : index < 32 ? "draft" : "published";
    const registrationRequired = included || index < 32;
    const eventStartsAt = index >= 34 ? "2020-01-01T12:00:00.000Z" : startsAt;
    const inserted = await migrationPool.query(
      `INSERT INTO app.church_events(event_number,title,event_type,location,starts_at,registration_required,capacity,status,created_at)
       VALUES($1,$2,'general','Local member pagination fixture',$3::timestamptz,$4,100,$5,$6::timestamptz) RETURNING id`,
      [`${eventPrefix}-${String(index).padStart(3, "0")}`, `${eventPrefix} ${String(index).padStart(3, "0")}`, eventStartsAt, registrationRequired, status, createdAt],
    );
    eventIds.push(inserted.rows[0].id);
  }

  for (let index = 0; index < 30; index += 1) {
    const status = index % 3 === 0 ? "registered" : index % 3 === 1 ? "attended" : "cancelled";
    const inserted = await migrationPool.query(
      `INSERT INTO app.event_registrations(event_id,member_id,attendee_name,phone_number,email,status,registered_by,created_at)
       VALUES($1,$2,$3,NULL,NULL,$4,$5,$6::timestamptz) RETURNING id`,
      [eventIds[index], memberIds[0], `QA Member One ${index}`, status, userIds[0], createdAt],
    );
    registrationIds.push(inserted.rows[0].id);
  }
  for (let index = 0; index < 7; index += 1) {
    const inserted = await migrationPool.query(
      `INSERT INTO app.event_registrations(event_id,member_id,attendee_name,phone_number,email,status,registered_by,created_at)
       VALUES($1,$2,$3,NULL,NULL,'registered',$4,$5::timestamptz) RETURNING id`,
      [eventIds[index], memberIds[1], `QA Member Two ${index}`, userIds[1], createdAt],
    );
    registrationIds.push(inserted.rows[0].id);
  }

  const memberOnePageOne = await getMemberEventOverview(userIds[0], 1, 1);
  const memberOnePageTwo = await getMemberEventOverview(userIds[0], 2, 2);
  const memberOnePageThree = await getMemberEventOverview(userIds[0], 3, 3);
  assert.equal(memberOnePageOne.upcomingPagination.total, baselineUpcoming.rows[0].total + 30);
  assert.equal(memberOnePageOne.upcomingPagination.page, 1);
  assert.equal(memberOnePageOne.registrationPagination.total, 30, "registration history includes cancelled records");
  assert.equal(memberOnePageOne.events.length, 12);
  assert.equal(memberOnePageTwo.events.length, 12);
  assert.equal(memberOnePageThree.events.length, Math.min(12, memberOnePageOne.upcomingPagination.total - 24));
  assert.equal(memberOnePageOne.registrations.length, 12);
  assert.equal(memberOnePageTwo.registrationPagination.page, 2);
  assert.equal(memberOnePageThree.registrationPagination.page, 3);
  assert.equal(memberOnePageThree.registrations.length, 6);

  const allUpcoming = [];
  for (let page = 1; page <= memberOnePageOne.upcomingPagination.totalPages; page += 1) {
    allUpcoming.push(...(await getMemberEventOverview(userIds[0], page, 1)).events);
  }
  assert.equal(new Set(allUpcoming.map((event) => event.id)).size, allUpcoming.length, "upcoming event pages must not overlap");
  assert.equal(allUpcoming.filter((event) => eventIds.slice(0, 30).includes(event.id)).length, 30);
  assert.ok(allUpcoming.slice(0, 30).every((event) => eventIds.slice(0, 30).includes(event.id)), "only published, future, registration-required fixtures must occupy the first 30 slots");
  assert.ok(allUpcoming.every((event) => !eventIds.slice(30).includes(event.id)), "draft, non-registration and past events must be excluded");
  for (let index = 1; index < 30; index += 1) {
    assert.ok(allUpcoming[index - 1].id.localeCompare(allUpcoming[index].id) < 0, "equal starts_at/created_at events must use ascending ID tie-break order");
  }
  const registrations = [];
  for (let page = 1; page <= memberOnePageOne.registrationPagination.totalPages; page += 1) {
    registrations.push(...(await getMemberEventOverview(userIds[0], 1, page)).registrations);
  }
  assert.equal(registrations.length, 30);
  assert.equal(new Set(registrations.map((registration) => registration.id)).size, 30);
  assert.ok(registrations.every((registration) => registration.event_id && eventIds.slice(0, 30).includes(registration.event_id)));
  for (let index = 1; index < registrations.length; index += 1) {
    assert.ok(registrations[index - 1].id.localeCompare(registrations[index].id) > 0, "equal registration timestamps must use descending registration ID tie-break order");
  }

  const eventZero = allUpcoming.find((event) => event.id === eventIds[0]);
  const eventTwo = allUpcoming.find((event) => event.id === eventIds[2]);
  assert.equal(eventZero.registration_count, 2, "event registration count includes both members");
  assert.ok(eventZero.my_registration_id, "member one active registration is visible on the event card");
  assert.equal(eventTwo.registration_count, 1, "cancelled registration must not count toward capacity");
  assert.equal(eventTwo.my_registration_id, null, "cancelled member registration must not be shown as active");

  const memberTwo = await getMemberEventOverview(userIds[1], 1, 1);
  assert.equal(memberTwo.registrationPagination.total, 7);
  assert.equal(memberTwo.registrations.length, 7);
  assert.ok(memberTwo.registrations.every((registration) => registration.event_id && eventIds.slice(0, 7).includes(registration.event_id)));
  assert.equal((await getMemberEventOverview(userIds[0], 999, 999)).upcomingPagination.page, memberOnePageOne.upcomingPagination.totalPages);
  assert.equal((await getMemberEventOverview(userIds[0], 999, 999)).registrationPagination.page, 3);
  const missingMember = await getMemberEventOverview(`missing-${suffix}`, 999, 999);
  assert.equal(missingMember.member, null);
  assert.equal(missingMember.upcomingPagination.total, 0);

  console.log("MEMBER_EVENT_DATABASE_PAGINATION_PASS: independent upcoming/history pages, registration privacy, active/cancelled counts, exclusions, stable ordering and bounds");
} catch (error) {
  console.error("MEMBER_EVENT_PAGINATION_DB_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (registrationIds.length) {
    try { await migrationPool.query("DELETE FROM app.event_registrations WHERE id=ANY($1::uuid[])", [registrationIds]); }
    catch (error) { cleanupFailures.push("event registration cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (eventIds.length) {
    try { await migrationPool.query("DELETE FROM app.church_events WHERE id=ANY($1::uuid[])", [eventIds]); }
    catch (error) { cleanupFailures.push("event cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (memberIds.length) {
    try { await migrationPool.query("DELETE FROM app.members WHERE id=ANY($1::uuid[])", [memberIds]); }
    catch (error) { cleanupFailures.push("member cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  for (const userId of userIds) {
    try { await context.internalAdapter.deleteUser(userId); }
    catch (error) { cleanupFailures.push("temporary user cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  try {
    const leftovers = await migrationPool.query(
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.members WHERE id=ANY($2::uuid[]))::int AS members,(SELECT count(*) FROM app.church_events WHERE id=ANY($3::uuid[]))::int AS events,(SELECT count(*) FROM app.event_registrations WHERE id=ANY($4::uuid[]))::int AS registrations',
      [userIds, memberIds, eventIds, registrationIds],
    );
    if (Object.values(leftovers.rows[0]).some((value) => Number(value) !== 0)) cleanupFailures.push("member event fixture cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("MEMBER_EVENT_PAGINATION_DB_CLEANUP_PASS: 36 events, 37 registrations, two members and two temporary users removed and verified");
  } catch (error) { cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error))); }
  await appPool.end();
  await migrationPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("MEMBER_EVENT_PAGINATION_DB_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
