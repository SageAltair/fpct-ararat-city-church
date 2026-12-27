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
    throw new Error(`Refusing member announcement pagination QA: ${label} connection is not the approved local database role.`);
  }
}

const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const migrationPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const { listMemberAnnouncements, listMemberAnnouncementsPage } = await import("../src/modules/communication/infrastructure/announcement-targeting.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const announcementPrefix = `QA-MEMBER-ANNOUNCEMENT-${suffix}`;
const userIds = [];
const memberIds = [];
const ministryIds = [];
const announcementIds = [];
const cleanupFailures = [];

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    migrationPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  for (let index = 0; index < 4; index += 1) {
    const user = await context.internalAdapter.createUser({
      name: `Local QA Announcement Member ${index + 1}`,
      email: `qa-member-announcement-${suffix}-${index}@example.test`,
      emailVerified: true,
      role: "member",
    });
    userIds.push(user.id);
    const member = await migrationPool.query(
      "INSERT INTO app.members(member_number,auth_user_id,first_name,last_name,membership_status) VALUES($1,$2,$3,'Announcement QA',$4) RETURNING id",
      [`QA-MEMBER-ANNOUNCEMENT-${suffix}-${index}`, user.id, `Member${index + 1}`, index === 3 ? "inactive" : "active"],
    );
    memberIds.push(member.rows[0].id);
  }

  for (const [name, status] of [["Target A", "active"], ["Target B", "active"], ["Target C", "inactive"]]) {
    const ministry = await migrationPool.query(
      "INSERT INTO app.ministries(name,status) VALUES($1,$2) RETURNING id",
      [`${announcementPrefix} ${name}`, status],
    );
    ministryIds.push(ministry.rows[0].id);
  }
  for (let index = 0; index < 3; index += 1) {
    await migrationPool.query(
      "INSERT INTO app.ministry_assignments(ministry_id,member_id,assignment_role,status) VALUES($1,$2,'member','active')",
      [ministryIds[index], memberIds[index]],
    );
  }

  const createdAt = "2999-01-01T12:00:00.000Z";
  const publishAt = "2020-01-01T00:00:00.000Z";
  for (let index = 0; index < 45; index += 1) {
    const targetMode = index < 20 ? "all_members" : "selected_ministries";
    const inserted = await migrationPool.query(
      `INSERT INTO app.announcements(announcement_number,title,body,status,publish_at,target_mode,created_at)
       VALUES($1,$2,'Synthetic member announcement body for pagination verification.','published',$3::timestamptz,$4,$5::timestamptz) RETURNING id`,
      [`${announcementPrefix}-${String(index).padStart(3, "0")}`, `${announcementPrefix} ${String(index).padStart(3, "0")}`, publishAt, targetMode, createdAt],
    );
    const announcementId = inserted.rows[0].id;
    announcementIds.push(announcementId);
    if (index >= 20 && index < 30) {
      await migrationPool.query("INSERT INTO app.announcement_ministry_targets(announcement_id,ministry_id) VALUES($1,$2)", [announcementId, ministryIds[0]]);
    } else if (index >= 30 && index < 40) {
      await migrationPool.query("INSERT INTO app.announcement_ministry_targets(announcement_id,ministry_id) VALUES($1,$2)", [announcementId, ministryIds[1]]);
    } else if (index >= 40) {
      await migrationPool.query("INSERT INTO app.announcement_ministry_targets(announcement_id,ministry_id) VALUES($1,$2)", [announcementId, ministryIds[2]]);
    }
  }

  const memberOnePageOne = await listMemberAnnouncementsPage(userIds[0], 20, 0);
  const memberOnePageTwo = await listMemberAnnouncementsPage(userIds[0], 20, 20);
  assert.equal(memberOnePageOne.total, 30);
  assert.equal(memberOnePageOne.rows.length, 20);
  assert.equal(memberOnePageTwo.total, 30);
  assert.equal(memberOnePageTwo.rows.length, 10);
  const memberOneItems = [...memberOnePageOne.rows, ...memberOnePageTwo.rows];
  assert.equal(new Set(memberOneItems.map((item) => item.id)).size, 30, "member announcement pages must not overlap");
  const expectedOne = new Set([...announcementIds.slice(0, 20), ...announcementIds.slice(20, 30)]);
  assert.deepEqual(new Set(memberOneItems.map((item) => item.id)), expectedOne, "member one must receive all-member and ministry-A announcements only");
  for (let index = 1; index < memberOneItems.length; index += 1) {
    assert.ok(memberOneItems[index - 1].id.localeCompare(memberOneItems[index].id) > 0, "equal publish/create timestamps must use descending ID ordering");
  }

  const memberTwo = await listMemberAnnouncementsPage(userIds[1], 20, 0);
  const memberTwoPageTwo = await listMemberAnnouncementsPage(userIds[1], 20, 20);
  assert.equal(memberTwo.total, 30);
  assert.equal(memberTwo.rows.length, 20);
  assert.equal(memberTwoPageTwo.rows.length, 10);
  assert.deepEqual(new Set([...memberTwo.rows, ...memberTwoPageTwo.rows].map((item) => item.id)), new Set([...announcementIds.slice(0, 20), ...announcementIds.slice(30, 40)]));
  const memberThree = await listMemberAnnouncementsPage(userIds[2], 20, 0);
  assert.equal(memberThree.total, 20, "inactive ministry assignments must not grant selected-ministry announcements");
  assert.deepEqual(new Set(memberThree.rows.map((item) => item.id)), new Set(announcementIds.slice(0, 20)));
  const memberFour = await listMemberAnnouncementsPage(userIds[3], 20, 0);
  assert.equal(memberFour.total, 20, "members without a ministry assignment receive all-member announcements only");
  assert.deepEqual(new Set(memberFour.rows.map((item) => item.id)), new Set(announcementIds.slice(0, 20)));

  const legacy = await listMemberAnnouncements(userIds[0]);
  assert.equal(legacy.length, 30, "legacy list API must preserve its recipient-scoped result");
  assert.deepEqual(new Set(legacy.map((item) => item.id)), expectedOne);
  const emptyPage = await listMemberAnnouncementsPage(userIds[0], 20, 9999);
  assert.equal(emptyPage.total, 30);
  assert.equal(emptyPage.rows.length, 0);

  console.log("MEMBER_ANNOUNCEMENT_DATABASE_PAGINATION_PASS: all-member and selected-ministry targeting, active assignment rules, four-member isolation, stable page order and legacy API");
} catch (error) {
  console.error("MEMBER_ANNOUNCEMENT_PAGINATION_DB_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (announcementIds.length) {
    try { await migrationPool.query("DELETE FROM app.announcement_ministry_targets WHERE announcement_id=ANY($1::uuid[])", [announcementIds]); }
    catch (error) { cleanupFailures.push("announcement target cleanup: " + (error instanceof Error ? error.message : String(error))); }
    try { await migrationPool.query("DELETE FROM app.announcements WHERE id=ANY($1::uuid[])", [announcementIds]); }
    catch (error) { cleanupFailures.push("announcement cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (memberIds.length) {
    try { await migrationPool.query("DELETE FROM app.ministry_assignments WHERE member_id=ANY($1::uuid[])", [memberIds]); }
    catch (error) { cleanupFailures.push("assignment cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (ministryIds.length) {
    try { await migrationPool.query("DELETE FROM app.ministries WHERE id=ANY($1::uuid[])", [ministryIds]); }
    catch (error) { cleanupFailures.push("ministry cleanup: " + (error instanceof Error ? error.message : String(error))); }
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
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.members WHERE id=ANY($2::uuid[]))::int AS members,(SELECT count(*) FROM app.ministries WHERE id=ANY($3::uuid[]))::int AS ministries,(SELECT count(*) FROM app.announcements WHERE id=ANY($4::uuid[]))::int AS announcements,(SELECT count(*) FROM app.announcement_ministry_targets WHERE announcement_id=ANY($4::uuid[]))::int AS targets',
      [userIds, memberIds, ministryIds, announcementIds],
    );
    if (Object.values(leftovers.rows[0]).some((value) => Number(value) !== 0)) cleanupFailures.push("member announcement fixture cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("MEMBER_ANNOUNCEMENT_PAGINATION_DB_CLEANUP_PASS: 45 announcements, 25 target links, three ministries, three assignments, four members and four temporary users removed and verified");
  } catch (error) { cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error))); }
  await appPool.end();
  await migrationPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("MEMBER_ANNOUNCEMENT_PAGINATION_DB_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
