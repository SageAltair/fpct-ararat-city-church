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
    throw new Error(`Refusing attendance pagination QA: ${label} connection is not the approved local database role.`);
  }
}

const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const migrationPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { databasePool } = await import("../src/lib/auth/index.ts");
const { listAttendanceSessionsPage } = await import("../src/modules/attendance/infrastructure/repository.ts");
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-ATTENDANCE-PAGINATION-${suffix}`;
const sessionIds = [];
const cleanupFailures = [];
let firstSessionId = null;
let secondSessionId = null;

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    migrationPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const staleBefore = await appPool.query(`
    SELECT count(*)::int AS total FROM app.attendance_sessions
    WHERE status='open' AND session_date + COALESCE(end_time,TIME '23:59:59')
      + CASE WHEN end_time IS NULL THEN INTERVAL '0' ELSE INTERVAL '2 hours' END
      < (now() AT TIME ZONE 'Africa/Dar_es_Salaam')
  `);
  assert.equal(staleBefore.rows[0].total, 0, "refuse to run the pagination test if it would auto-close pre-existing local sessions");

  const createdAt = "2999-01-01T12:00:00.000Z";
  for (let index = 0; index < 60; index += 1) {
    const inserted = await migrationPool.query(
      `INSERT INTO app.attendance_sessions(session_number,title,session_type,session_date,venue,status,created_at)
       VALUES($1,$2,$3,'2999-01-01','Local pagination fixture',$4,$5::timestamptz) RETURNING id`,
      [
        `${prefix}-${String(index).padStart(3, "0")}`,
        `${prefix} ${String(index).padStart(3, "0")}`,
        index % 2 === 0 ? "sunday_service" : "ministry_meeting",
        index < 40 ? "closed" : "cancelled",
        createdAt,
      ],
    );
    sessionIds.push(inserted.rows[0].id);
    if (index === 0) firstSessionId = inserted.rows[0].id;
    if (index === 1) secondSessionId = inserted.rows[0].id;
  }

  await migrationPool.query(
    `INSERT INTO app.attendance_records(session_id,attendee_name)
     VALUES($1,'Pagination Attendee One'),($1,'Pagination Attendee Two'),($2,'Pagination Attendee Three')`,
    [firstSessionId, secondSessionId],
  );

  const pageOne = await listAttendanceSessionsPage(prefix, 1, 25);
  const pageTwo = await listAttendanceSessionsPage(prefix, 2, 25);
  const pageThree = await listAttendanceSessionsPage(prefix, 3, 25);
  assert.equal(pageOne.total, 60);
  assert.equal(pageOne.page, 1);
  assert.equal(pageOne.pageSize, 25);
  assert.equal(pageOne.sessions.length, 25);
  assert.equal(pageTwo.page, 2);
  assert.equal(pageTwo.sessions.length, 25);
  assert.equal(pageThree.page, 3);
  assert.equal(pageThree.sessions.length, 10);

  const allSessions = [...pageOne.sessions, ...pageTwo.sessions, ...pageThree.sessions];
  const ids = allSessions.map((session) => session.id);
  assert.equal(new Set(ids).size, 60, "attendance session pages must not overlap");
  assert.deepEqual(new Set(ids), new Set(sessionIds), "all fixture sessions must appear exactly once");
  assert.ok(allSessions.every((session) => new Date(session.session_date).toISOString().slice(0, 10) === "2999-01-01"));
  assert.ok(allSessions.every((session) => session.qr_checkin_available === false), "closed/cancelled sessions must not expose QR check-in");
  for (let index = 1; index < allSessions.length; index += 1) {
    assert.ok(allSessions[index - 1].id.localeCompare(allSessions[index].id) > 0, "equal date/time sessions must use descending ID tie-break order");
  }
  assert.equal(allSessions.find((session) => session.id === firstSessionId)?.attendance_count, 2);
  assert.equal(allSessions.find((session) => session.id === secondSessionId)?.attendance_count, 1);

  const clamped = await listAttendanceSessionsPage(prefix, 999, 25);
  assert.equal(clamped.page, 3);
  const sizeBounded = await listAttendanceSessionsPage(prefix, 1, 500);
  assert.equal(sizeBounded.pageSize, 100);
  assert.equal(sizeBounded.sessions.length, 60);
  const defaulted = await listAttendanceSessionsPage(prefix, 0, 0);
  assert.equal(defaulted.page, 1);
  assert.equal(defaulted.pageSize, 25);
  const empty = await listAttendanceSessionsPage(`${prefix}-missing`, 999, 25);
  assert.equal(empty.total, 0);
  assert.equal(empty.page, 1);
  assert.equal(empty.sessions.length, 0);

  const staleAfter = await appPool.query(`
    SELECT count(*)::int AS total FROM app.attendance_sessions
    WHERE status='open' AND session_date + COALESCE(end_time,TIME '23:59:59')
      + CASE WHEN end_time IS NULL THEN INTERVAL '0' ELSE INTERVAL '2 hours' END
      < (now() AT TIME ZONE 'Africa/Dar_es_Salaam')
  `);
  assert.equal(staleAfter.rows[0].total, 0, "pagination verification must not create stale open sessions");
  console.log("ATTENDANCE_DATABASE_PAGINATION_PASS: three-page traversal, unique rows, stable date/time/ID ordering, counts, QR state and page bounds");
} catch (error) {
  console.error("ATTENDANCE_PAGINATION_DB_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (sessionIds.length) {
    try {
      await migrationPool.query("DELETE FROM app.attendance_records WHERE session_id=ANY($1::uuid[])", [sessionIds]);
      await migrationPool.query("DELETE FROM app.attendance_sessions WHERE id=ANY($1::uuid[])", [sessionIds]);
      const remaining = await migrationPool.query("SELECT count(*)::int AS total FROM app.attendance_sessions WHERE session_number LIKE $1", [`${prefix}-%`]);
      if (remaining.rows[0].total !== 0) cleanupFailures.push(`attendance cleanup left ${remaining.rows[0].total} sessions`);
      else console.log(`ATTENDANCE_PAGINATION_DB_CLEANUP_PASS: ${sessionIds.length} sessions and three attendance records removed and verified`);
    } catch (error) {
      cleanupFailures.push("attendance fixture cleanup: " + (error instanceof Error ? error.message : String(error)));
    }
  }
  await appPool.end();
  await migrationPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("ATTENDANCE_PAGINATION_DB_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
