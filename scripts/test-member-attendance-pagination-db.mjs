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
    throw new Error(`Refusing member attendance pagination QA: ${label} connection is not the approved local database role.`);
  }
}

const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const migrationPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const { getMemberAttendanceHistoryPage } = await import("../src/modules/attendance/infrastructure/repository.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const sessionPrefix = `QA-MEMBER-ATTENDANCE-${suffix}`;
const sessionIds = [];
const userIds = [];
const memberIds = [];
const cleanupFailures = [];

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    migrationPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  for (const [index, role] of [[0, "member"], [1, "member"]]) {
    const user = await context.internalAdapter.createUser({
      name: `Local QA Attendance Member ${index + 1}`,
      email: `qa-member-attendance-${suffix}-${index}@example.test`,
      emailVerified: true,
      role,
    });
    userIds.push(user.id);
    const member = await migrationPool.query(
      "INSERT INTO app.members(member_number,auth_user_id,first_name,last_name,membership_status) VALUES($1,$2,$3,'Pagination','active') RETURNING id",
      [`QA-MEMBER-ATTENDANCE-${suffix}-${index}`, user.id, `Member${index + 1}`],
    );
    memberIds.push(member.rows[0].id);
  }

  const createdAt = "2999-01-01T12:00:00.000Z";
  const checkedInAt = "2999-01-01T13:00:00.000Z";
  for (let index = 0; index < 67; index += 1) {
    const status = index >= 60 && index < 62 ? "cancelled" : "closed";
    const inserted = await migrationPool.query(
      `INSERT INTO app.attendance_sessions(session_number,title,session_type,session_date,venue,status,created_at)
       VALUES($1,$2,'sunday_service','2999-01-01','Local member pagination fixture',$3,$4::timestamptz) RETURNING id`,
      [`${sessionPrefix}-${String(index).padStart(3, "0")}`, `${sessionPrefix} ${String(index).padStart(3, "0")}`, status, createdAt],
    );
    sessionIds.push(inserted.rows[0].id);
    const memberId = index < 62 ? memberIds[0] : memberIds[1];
    await migrationPool.query(
      "INSERT INTO app.attendance_records(session_id,member_id,check_in_method,checked_in_at) VALUES($1,$2,'manual',$3::timestamptz)",
      [inserted.rows[0].id, memberId, checkedInAt],
    );
  }

  const memberOnePageOne = await getMemberAttendanceHistoryPage(memberIds[0], 1);
  const memberOnePageTwo = await getMemberAttendanceHistoryPage(memberIds[0], 2);
  const memberOnePageThree = await getMemberAttendanceHistoryPage(memberIds[0], 3);
  assert.equal(memberOnePageOne.total, 60, "member history must exclude cancelled sessions");
  assert.equal(memberOnePageOne.latestSessionDate, "2999-01-01", "latest date must preserve the local calendar date");
  assert.equal(memberOnePageOne.page, 1);
  assert.equal(memberOnePageOne.pageSize, 25);
  assert.equal(memberOnePageOne.items.length, 25);
  assert.equal(memberOnePageTwo.items.length, 25);
  assert.equal(memberOnePageThree.page, 3);
  assert.equal(memberOnePageThree.items.length, 10);
  const memberOneItems = [...memberOnePageOne.items, ...memberOnePageTwo.items, ...memberOnePageThree.items];
  const memberOneIds = memberOneItems.map((item) => item.id);
  assert.equal(new Set(memberOneIds).size, 60, "member pages must not overlap");
  assert.ok(memberOneItems.every((item) => sessionIds.slice(0, 62).includes(item.session_id)));
  assert.ok(memberOneItems.every((item) => item.session_id && !sessionIds.slice(62).includes(item.session_id)), "member history must not leak another member's attendance");
  for (let index = 1; index < memberOneItems.length; index += 1) {
    assert.ok(memberOneItems[index - 1].id.localeCompare(memberOneItems[index].id) > 0, "equal date/time attendance records must use descending record ID order");
  }

  const memberTwoPage = await getMemberAttendanceHistoryPage(memberIds[1], 1);
  assert.equal(memberTwoPage.total, 5, "second member count must remain independently scoped");
  assert.equal(memberTwoPage.items.length, 5);
  assert.ok(memberTwoPage.items.every((item) => sessionIds.slice(62).includes(item.session_id)));
  const clamped = await getMemberAttendanceHistoryPage(memberIds[0], 999);
  assert.equal(clamped.page, 3);
  const sizeBounded = await getMemberAttendanceHistoryPage(memberIds[0], 1, 500);
  assert.equal(sizeBounded.pageSize, 100);
  assert.equal(sizeBounded.items.length, 60);
  const empty = await getMemberAttendanceHistoryPage("00000000-0000-4000-8000-000000000000", 999);
  assert.equal(empty.total, 0);
  assert.equal(empty.page, 1);
  assert.equal(empty.items.length, 0);

  console.log("MEMBER_ATTENDANCE_DATABASE_PAGINATION_PASS: three-page history, cancelled-session exclusion, local date, stable ordering, page bounds and member isolation");
} catch (error) {
  console.error("MEMBER_ATTENDANCE_PAGINATION_DB_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (sessionIds.length) {
    try {
      await migrationPool.query("DELETE FROM app.attendance_records WHERE session_id=ANY($1::uuid[])", [sessionIds]);
      await migrationPool.query("DELETE FROM app.attendance_sessions WHERE id=ANY($1::uuid[])", [sessionIds]);
    } catch (error) {
      cleanupFailures.push("attendance session/record cleanup: " + (error instanceof Error ? error.message : String(error)));
    }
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
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.members WHERE id=ANY($2::uuid[]))::int AS members,(SELECT count(*) FROM app.attendance_sessions WHERE session_number LIKE $3)::int AS sessions,(SELECT count(*) FROM app.attendance_records WHERE session_id=ANY($4::uuid[]))::int AS records',
      [userIds, memberIds, `${sessionPrefix}-%`, sessionIds],
    );
    if (Object.values(leftovers.rows[0]).some((value) => Number(value) !== 0)) cleanupFailures.push("temporary attendance fixture cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("MEMBER_ATTENDANCE_PAGINATION_DB_CLEANUP_PASS: 67 sessions, 67 attendance rows, two members and two temporary users removed and verified");
  } catch (error) { cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error))); }
  await appPool.end();
  await migrationPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("MEMBER_ATTENDANCE_PAGINATION_DB_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
