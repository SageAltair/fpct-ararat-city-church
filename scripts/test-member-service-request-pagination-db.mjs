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
    throw new Error(`Refusing member service-request pagination QA: ${label} connection is not the approved local database role.`);
  }
}

const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const migrationPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const { listMyServiceRequestsPage } = await import("../src/modules/service-requests/infrastructure/repository.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const requestPrefix = `QA-MEMBER-SERVICE-PAGINATION-${suffix}`;
const staffNoteSentinel = `PRIVATE-STAFF-NOTE-${suffix}`;
const userIds = [];
const memberIds = [];
const requestIds = [];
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
      name: `Local QA Service Request Member ${index + 1}`,
      email: `qa-service-request-member-${suffix}-${index}@example.test`,
      emailVerified: true,
      role: "member",
    });
    userIds.push(user.id);
    const member = await migrationPool.query(
      "INSERT INTO app.members(member_number,auth_user_id,first_name,last_name,membership_status) VALUES($1,$2,$3,'Request QA','active') RETURNING id",
      [`QA-SERVICE-REQUEST-${suffix}-${index}`, user.id, `Member${index + 1}`],
    );
    memberIds.push(member.rows[0].id);
  }

  const createdAtBase = Date.UTC(2999, 0, 1, 12, 0, 0);
  for (let index = 0; index < 67; index += 1) {
    const ownerIndex = index < 60 ? 0 : 1;
    const localIndex = ownerIndex === 0 ? index : index - 60;
    const createdAt = new Date(createdAtBase + Math.floor(localIndex / 5) * 60_000).toISOString();
    const confidentiality = localIndex % 4 === 0 ? "pastoral" : "standard";
    const status = ["submitted", "under_review", "approved", "declined"][localIndex % 4];
    const inserted = await migrationPool.query(
      `INSERT INTO app.service_requests
        (request_number,member_id,submitted_by,request_type,subject,details,confidentiality,status,staff_note,created_at)
       VALUES($1,$2,$3,'membership_letter',$4,'Synthetic local pagination request details.',$5,$6,$7,$8::timestamptz)
       RETURNING id`,
      [
        `${requestPrefix}-${String(index).padStart(3, "0")}`,
        memberIds[ownerIndex],
        userIds[ownerIndex],
        `${requestPrefix} subject ${String(index).padStart(3, "0")}`,
        confidentiality,
        status,
        staffNoteSentinel,
        createdAt,
      ],
    );
    requestIds.push(inserted.rows[0].id);
  }

  const memberOnePageOne = await listMyServiceRequestsPage(userIds[0], 1);
  const memberOnePageTwo = await listMyServiceRequestsPage(userIds[0], 2);
  const memberOnePageThree = await listMyServiceRequestsPage(userIds[0], 3);
  assert.equal(memberOnePageOne.total, 60);
  assert.equal(memberOnePageOne.page, 1);
  assert.equal(memberOnePageOne.pageSize, 25);
  assert.equal(memberOnePageOne.items.length, 25);
  assert.equal(memberOnePageTwo.items.length, 25);
  assert.equal(memberOnePageThree.page, 3);
  assert.equal(memberOnePageThree.items.length, 10);
  const memberOneItems = [...memberOnePageOne.items, ...memberOnePageTwo.items, ...memberOnePageThree.items];
  const memberOneIds = memberOneItems.map((item) => item.id);
  assert.equal(new Set(memberOneIds).size, 60, "member request pages must not overlap");
  assert.ok(memberOneItems.every((item) => item.request_number.startsWith(requestPrefix)));
  assert.ok(memberOneItems.every((item) => !Object.hasOwn(item, "staff_note")), "member projection must never include staff-only notes");
  assert.ok(memberOneItems.every((item) => !Object.hasOwn(item, "assigned_to") && !Object.hasOwn(item, "member_name")));
  assert.ok(!JSON.stringify(memberOneItems).includes(staffNoteSentinel), "staff-note sentinel must not appear in member results");
  for (let index = 1; index < memberOneItems.length; index += 1) {
    const previous = memberOneItems[index - 1];
    const current = memberOneItems[index];
    const previousCreated = new Date(previous.created_at).getTime();
    const currentCreated = new Date(current.created_at).getTime();
    assert.ok(previousCreated >= currentCreated, "member requests must remain newest-first");
    if (previousCreated === currentCreated) assert.ok(previous.id.localeCompare(current.id) > 0, "equal creation times must use descending ID tie-break order");
  }

  const memberTwoPage = await listMyServiceRequestsPage(userIds[1], 1);
  assert.equal(memberTwoPage.total, 7, "second member count must be independently scoped");
  assert.equal(memberTwoPage.items.length, 7);
  assert.ok(memberTwoPage.items.every((item) => requestIds.slice(60).includes(item.id)));
  const clamped = await listMyServiceRequestsPage(userIds[0], 999);
  assert.equal(clamped.page, 3);
  const sizeBounded = await listMyServiceRequestsPage(userIds[0], 1, 500);
  assert.equal(sizeBounded.pageSize, 100);
  assert.equal(sizeBounded.items.length, 60);
  const empty = await listMyServiceRequestsPage(`missing-${userIds[0]}`, 999);
  assert.equal(empty.total, 0);
  assert.equal(empty.page, 1);
  assert.equal(empty.items.length, 0);

  console.log("MEMBER_SERVICE_REQUEST_DATABASE_PAGINATION_PASS: three-page traversal, unique rows, strict submitter isolation, staff-note exclusion, ordering and page bounds");
} catch (error) {
  console.error("MEMBER_SERVICE_REQUEST_PAGINATION_DB_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (requestIds.length) {
    try { await migrationPool.query("DELETE FROM app.service_requests WHERE id=ANY($1::uuid[])", [requestIds]); }
    catch (error) { cleanupFailures.push("service request cleanup: " + (error instanceof Error ? error.message : String(error))); }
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
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.members WHERE id=ANY($2::uuid[]))::int AS members,(SELECT count(*) FROM app.service_requests WHERE id=ANY($3::uuid[]))::int AS requests',
      [userIds, memberIds, requestIds],
    );
    if (Object.values(leftovers.rows[0]).some((value) => Number(value) !== 0)) cleanupFailures.push("service request fixture cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("MEMBER_SERVICE_REQUEST_PAGINATION_DB_CLEANUP_PASS: 67 requests, two members and two temporary users removed and verified");
  } catch (error) { cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error))); }
  await appPool.end();
  await migrationPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("MEMBER_SERVICE_REQUEST_PAGINATION_DB_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
