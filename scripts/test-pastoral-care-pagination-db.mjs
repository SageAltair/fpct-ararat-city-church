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
    throw new Error(`Refusing pastoral-care pagination QA: ${label} connection is not the approved local database role.`);
  }
}

const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const migrationPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const {
  listPrayerRequestsPage,
  getMyPrayerRequestsPage,
  listPastoralCasesPage,
} = await import("../src/modules/care/infrastructure/repository.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const prayerPrefix = `QA-CARE-PRAYER-${suffix}`;
const casePrefix = `QA-CARE-CASE-${suffix}`;
const responseSentinel = `PRIVATE-PRAYER-RESPONSE-${suffix}`;
const userIds = [];
const memberIds = [];
const prayerIds = [];
const caseIds = [];
const noteIds = [];
const cleanupFailures = [];

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    migrationPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const roles = ["member", "member", "pastor", "pastor", "pastor"];
  for (let index = 0; index < roles.length; index += 1) {
    const user = await context.internalAdapter.createUser({
      name: `Local QA Care Identity ${index + 1}`,
      email: `qa-care-pagination-${suffix}-${index}@example.test`,
      emailVerified: true,
      role: roles[index],
    });
    userIds.push(user.id);
    if (index < 2) {
      const member = await migrationPool.query(
        "INSERT INTO app.members(member_number,auth_user_id,first_name,last_name,membership_status) VALUES($1,$2,$3,'Care QA','active') RETURNING id",
        [`QA-CARE-MEMBER-${suffix}-${index}`, user.id, `Member${index + 1}`],
      );
      memberIds.push(member.rows[0].id);
    }
  }
  const [memberOne, memberTwo, staffA, staffB, staffC] = userIds;

  const createdAtBase = Date.UTC(2999, 0, 1, 12, 0, 0);
  for (let index = 0; index < 45; index += 1) {
    const ownerIndex = index < 30 ? 0 : 1;
    const localIndex = ownerIndex === 0 ? index : index - 30;
    const confidentiality = index < 25 ? "pastoral" : "leadership";
    const status = ["open", "praying", "answered"][localIndex % 3];
    const inserted = await migrationPool.query(
      `INSERT INTO app.prayer_requests
        (request_number,member_id,submitted_by,requester_name,subject,request_text,confidentiality,status,assigned_to,response_notes,created_at)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::timestamptz) RETURNING id`,
      [
        `${prayerPrefix}-${String(index).padStart(3, "0")}`,
        memberIds[ownerIndex],
        userIds[ownerIndex],
        `QA Requester ${ownerIndex + 1}`,
        `${prayerPrefix} subject ${String(index).padStart(3, "0")}`,
        `Synthetic prayer request text ${String(index).padStart(3, "0")}.`,
        confidentiality,
        status,
        staffA,
        responseSentinel,
        new Date(createdAtBase + index * 1_000).toISOString(),
      ],
    );
    prayerIds.push(inserted.rows[0].id);
  }

  const memberPrayerPageOne = await getMyPrayerRequestsPage(memberOne, 1);
  const memberPrayerPageTwo = await getMyPrayerRequestsPage(memberOne, 2);
  assert.equal(memberPrayerPageOne.total, 30);
  assert.equal(memberPrayerPageOne.page, 1);
  assert.equal(memberPrayerPageOne.items.length, 25);
  assert.equal(memberPrayerPageTwo.page, 2);
  assert.equal(memberPrayerPageTwo.items.length, 5);
  const memberPrayerItems = [...memberPrayerPageOne.items, ...memberPrayerPageTwo.items];
  assert.equal(new Set(memberPrayerItems.map((item) => item.id)).size, 30);
  assert.ok(memberPrayerItems.every((item) => !Object.hasOwn(item, "response_notes") && !Object.hasOwn(item, "assigned_to")));
  assert.ok(memberPrayerItems.every((item) => item.request_number.startsWith(prayerPrefix)));
  const secondMemberPrayer = await getMyPrayerRequestsPage(memberTwo, 1);
  assert.equal(secondMemberPrayer.total, 15);
  assert.equal(secondMemberPrayer.items.length, 15);
  assert.ok(secondMemberPrayer.items.every((item) => prayerIds.slice(30).includes(item.id)));
  const memberScopedPrayer = await listPrayerRequestsPage(memberOne, undefined, 1);
  assert.equal(memberScopedPrayer.total, 30);
  assert.ok(memberScopedPrayer.items.every((item) => item.response_notes === null && item.assigned_to === null && item.assigned_name === null));
  assert.ok(!JSON.stringify(memberScopedPrayer.items).includes(responseSentinel));

  const leadershipPrayer = await listPrayerRequestsPage(undefined, "leadership", 1);
  const pastoralPrayerPageOne = await listPrayerRequestsPage(undefined, "pastoral", 1);
  const pastoralPrayerPageTwo = await listPrayerRequestsPage(undefined, "pastoral", 2);
  assert.equal(leadershipPrayer.total, 20);
  assert.equal(leadershipPrayer.items.length, 20);
  assert.ok(leadershipPrayer.items.every((item) => item.confidentiality === "leadership"));
  assert.ok(leadershipPrayer.items.every((item) => item.response_notes === responseSentinel && item.assigned_to === staffA));
  assert.equal(pastoralPrayerPageOne.total, 25);
  assert.equal(pastoralPrayerPageOne.pageSize, 20);
  assert.equal(pastoralPrayerPageOne.items.length, 20);
  assert.equal(pastoralPrayerPageTwo.items.length, 5);
  assert.ok([...pastoralPrayerPageOne.items, ...pastoralPrayerPageTwo.items].every((item) => item.confidentiality === "pastoral"));
  assert.equal((await listPrayerRequestsPage(undefined, "missing", 999)).total, 0);
  assert.equal((await getMyPrayerRequestsPage(memberOne, 999)).page, 2);

  const caseBaseline = await appPool.query("SELECT count(*)::int AS total FROM app.pastoral_cases");
  const caseCreatedAt = "2999-01-02T12:00:00.000Z";
  for (let index = 0; index < 25; index += 1) {
    const assignedTo = index === 0 ? staffA : staffB;
    const inserted = await migrationPool.query(
      `INSERT INTO app.pastoral_cases(case_number,member_id,case_type,priority,status,assigned_to,opened_by,summary,created_at)
       VALUES($1,$2,'counselling','urgent','open',$3,$4,$5,$6::timestamptz) RETURNING id`,
      [
        `${casePrefix}-${String(index).padStart(3, "0")}`,
        memberIds[index % 2],
        assignedTo,
        staffB,
        `Synthetic confidential care case ${String(index).padStart(3, "0")}.`,
        caseCreatedAt,
      ],
    );
    caseIds.push(inserted.rows[0].id);
  }

  const noteFixtures = [
    [caseIds[0], `PASTORAL-NOTE-A-${suffix}`, "pastoral", staffB],
    [caseIds[0], `CASE-TEAM-NOTE-A-${suffix}`, "case_team", staffB],
    [caseIds[1], `PASTORAL-NOTE-B-${suffix}`, "pastoral", staffB],
    [caseIds[1], `CASE-TEAM-NOTE-B-${suffix}`, "case_team", staffB],
    [caseIds[1], `CASE-TEAM-NOTE-C-${suffix}`, "case_team", staffC],
  ];
  for (const [caseId, note, visibility, createdBy] of noteFixtures) {
    const inserted = await migrationPool.query(
      "INSERT INTO app.pastoral_case_notes(case_id,note,visibility,created_by) VALUES($1,$2,$3,$4) RETURNING id",
      [caseId, note, visibility, createdBy],
    );
    noteIds.push(inserted.rows[0].id);
  }

  const casePageOne = await listPastoralCasesPage(staffA, 1);
  const casePageTwo = await listPastoralCasesPage(staffA, 2);
  assert.equal(casePageOne.total, caseBaseline.rows[0].total + 25, "case count must include exactly the 25 temporary cases");
  assert.equal(casePageOne.pageSize, 20);
  assert.ok(casePageOne.items.length <= 20 && casePageTwo.items.length <= 20);
  assert.equal(casePageOne.page, 1);
  assert.equal(casePageTwo.page, 2);
  const firstCasePages = [...casePageOne.items, ...casePageTwo.items];
  assert.equal(new Set(firstCasePages.map((item) => item.id)).size, firstCasePages.length, "pastoral case pages must not overlap");
  assert.equal(firstCasePages.filter((item) => caseIds.includes(item.id)).length, 25, "future-dated synthetic cases must appear on the first two pages");
  assert.ok(firstCasePages.slice(0, 25).every((item) => item.priority === "urgent"));

  async function findFixtureCase(actorId, caseId) {
    const pageOne = await listPastoralCasesPage(actorId, 1);
    const pageTwo = await listPastoralCasesPage(actorId, 2);
    return [...pageOne.items, ...pageTwo.items].find((item) => item.id === caseId);
  }
  const assignedView = await findFixtureCase(staffA, caseIds[0]);
  const unrelatedView = await findFixtureCase(staffA, caseIds[1]);
  const outsiderView = await findFixtureCase(staffC, caseIds[1]);
  const openedByView = await findFixtureCase(staffB, caseIds[1]);
  assert.ok(assignedView && unrelatedView && outsiderView && openedByView);
  const assignedNotes = assignedView.notes.map((note) => note.note);
  assert.ok(assignedNotes.includes(noteFixtures[0][1]) && assignedNotes.includes(noteFixtures[1][1]), "assigned case owner must see pastoral and case-team notes");
  const unrelatedNotes = unrelatedView.notes.map((note) => note.note);
  assert.ok(unrelatedNotes.includes(noteFixtures[2][1]));
  assert.ok(!unrelatedNotes.includes(noteFixtures[3][1]) && !unrelatedNotes.includes(noteFixtures[4][1]), "unassigned staff must not see another case team's notes");
  const outsiderNotes = outsiderView.notes.map((note) => note.note);
  assert.ok(outsiderNotes.includes(noteFixtures[2][1]) && outsiderNotes.includes(noteFixtures[4][1]), "note author must retain access to their own case-team note");
  assert.ok(!outsiderNotes.includes(noteFixtures[3][1]));
  const openedNotes = openedByView.notes.map((note) => note.note);
  assert.ok(openedNotes.includes(noteFixtures[2][1]) && openedNotes.includes(noteFixtures[3][1]), "case opener must see case-team notes");

  const clampedCases = await listPastoralCasesPage(staffA, 999);
  assert.equal(clampedCases.page, clampedCases.totalPages);
  console.log("PASTORAL_CARE_DATABASE_PAGINATION_PASS: member prayer isolation, confidentiality filters, response-note protection, case pagination and case-team note visibility");
} catch (error) {
  console.error("PASTORAL_CARE_PAGINATION_DB_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (prayerIds.length) {
    try { await migrationPool.query("DELETE FROM app.prayer_requests WHERE id=ANY($1::uuid[])", [prayerIds]); }
    catch (error) { cleanupFailures.push("prayer request cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (caseIds.length) {
    try {
      await migrationPool.query("DELETE FROM app.pastoral_case_notes WHERE case_id=ANY($1::uuid[])", [caseIds]);
      await migrationPool.query("DELETE FROM app.pastoral_cases WHERE id=ANY($1::uuid[])", [caseIds]);
    } catch (error) { cleanupFailures.push("pastoral case/note cleanup: " + (error instanceof Error ? error.message : String(error))); }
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
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.members WHERE id=ANY($2::uuid[]))::int AS members,(SELECT count(*) FROM app.prayer_requests WHERE id=ANY($3::uuid[]))::int AS prayers,(SELECT count(*) FROM app.pastoral_cases WHERE id=ANY($4::uuid[]))::int AS cases,(SELECT count(*) FROM app.pastoral_case_notes WHERE id=ANY($5::uuid[]))::int AS notes',
      [userIds, memberIds, prayerIds, caseIds, noteIds],
    );
    if (Object.values(leftovers.rows[0]).some((value) => Number(value) !== 0)) cleanupFailures.push("pastoral-care fixture cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("PASTORAL_CARE_PAGINATION_DB_CLEANUP_PASS: 45 prayer requests, 25 cases, five notes, two members and five temporary users removed and verified");
  } catch (error) { cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error))); }
  await appPool.end();
  await migrationPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("PASTORAL_CARE_PAGINATION_DB_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
