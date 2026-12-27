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
    throw new Error(`Refusing admin service-request pagination QA: ${label} connection is not the approved local database role.`);
  }
}

const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const migrationPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const { listServiceRequestsPage } = await import("../src/modules/service-requests/infrastructure/repository.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-ADMIN-SERVICE-PAGINATION-${suffix}`;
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

  for (let index = 0; index < 4; index += 1) {
    const role = index < 2 ? "member" : "pastor";
    const user = await context.internalAdapter.createUser({
      name: `Local QA Admin Request Identity ${index + 1}`,
      email: `qa-admin-service-request-${suffix}-${index}@example.test`,
      emailVerified: true,
      role,
    });
    userIds.push(user.id);
    if (index < 2) {
      const member = await migrationPool.query(
        "INSERT INTO app.members(member_number,auth_user_id,first_name,last_name,membership_status) VALUES($1,$2,$3,'Admin Request QA','active') RETURNING id",
        [`QA-ADMIN-REQUEST-${suffix}-${index}`, user.id, `Member${index + 1}`],
      );
      memberIds.push(member.rows[0].id);
    }
  }
  const [memberOne, memberTwo, staffA, staffB] = userIds;
  const createdAt = "2999-01-01T12:00:00.000Z";

  for (let index = 0; index < 45; index += 1) {
    const ownerIndex = index % 2;
    const assignedTo = index < 20 || index >= 40 ? staffA : index < 35 ? staffB : null;
    const confidentiality = index >= 40 ? "pastoral" : "standard";
    const status = ["submitted", "under_review", "approved", "declined"][index % 4];
    const requestType = index % 2 === 0 ? "membership_letter" : "baptism";
    const inserted = await migrationPool.query(
      `INSERT INTO app.service_requests
        (request_number,member_id,submitted_by,request_type,subject,details,confidentiality,status,assigned_to,staff_note,created_at)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::timestamptz) RETURNING id`,
      [
        `${prefix}-${String(index).padStart(3, "0")}`,
        memberIds[ownerIndex],
        ownerIndex === 0 ? memberOne : memberTwo,
        requestType,
        `${prefix} subject ${String(index).padStart(3, "0")}`,
        `Synthetic admin service request details ${String(index).padStart(3, "0")}.`,
        confidentiality,
        status,
        assignedTo,
        `Synthetic staff note ${suffix}`,
        createdAt,
      ],
    );
    requestIds.push(inserted.rows[0].id);
  }

  const staffAStandardOne = await listServiceRequestsPage({ assignedTo: staffA, includePastoral: false, query: prefix, page: 1, pageSize: 10 });
  const staffAStandardTwo = await listServiceRequestsPage({ assignedTo: staffA, includePastoral: false, query: prefix, page: 2, pageSize: 10 });
  assert.equal(staffAStandardOne.total, 20);
  assert.equal(staffAStandardOne.page, 1);
  assert.equal(staffAStandardOne.pageSize, 10);
  assert.equal(staffAStandardOne.items.length, 10);
  assert.equal(staffAStandardTwo.page, 2);
  assert.equal(staffAStandardTwo.items.length, 10);
  const staffAStandardItems = [...staffAStandardOne.items, ...staffAStandardTwo.items];
  assert.equal(new Set(staffAStandardItems.map((item) => item.id)).size, 20);
  assert.ok(staffAStandardItems.every((item) => item.assigned_to === staffA && item.confidentiality === "standard"));
  assert.deepEqual(staffAStandardOne.counts, { submitted: 5, under_review: 5, approved: 5 });
  const statusOrder = { submitted: 0, under_review: 1, approved: 2, declined: 3 };
  for (let index = 1; index < staffAStandardItems.length; index += 1) {
    const previous = staffAStandardItems[index - 1];
    const current = staffAStandardItems[index];
    assert.ok(statusOrder[previous.status] <= statusOrder[current.status], "queue status priority must be preserved across pages");
    if (previous.status === current.status) assert.ok(previous.id.localeCompare(current.id) > 0, "equal timestamps must use descending ID tie-break order");
  }

  const staffAAll = await listServiceRequestsPage({ assignedTo: staffA, includePastoral: true, query: prefix, page: 1, pageSize: 100 });
  assert.equal(staffAAll.total, 25, "pastor scope may include assigned pastoral requests");
  assert.equal(staffAAll.pageSize, 100);
  assert.ok(staffAAll.items.some((item) => item.confidentiality === "pastoral"));
  const staffBStandard = await listServiceRequestsPage({ assignedTo: staffB, includePastoral: false, query: prefix, page: 1, pageSize: 100 });
  assert.equal(staffBStandard.total, 15);
  assert.ok(staffBStandard.items.every((item) => item.assigned_to === staffB && item.confidentiality === "standard"));
  const standardQueue = await listServiceRequestsPage({ includePastoral: false, query: prefix, page: 1, pageSize: 100 });
  assert.equal(standardQueue.total, 40, "standard queue must exclude all pastoral-only fixtures");
  assert.ok(standardQueue.items.every((item) => item.confidentiality === "standard"));
  const pastoralQueue = await listServiceRequestsPage({ includePastoral: true, query: prefix, page: 1, pageSize: 100 });
  assert.equal(pastoralQueue.total, 45);
  assert.equal(pastoralQueue.items.length, 45);

  const filtered = await listServiceRequestsPage({
    assignedTo: staffA,
    includePastoral: false,
    query: prefix,
    status: "submitted",
    requestType: "membership_letter",
    page: 1,
    pageSize: 10,
  });
  assert.equal(filtered.total, 5, "search, status and request-type filters must be applied before pagination");
  assert.ok(filtered.items.every((item) => item.status === "submitted" && item.request_type === "membership_letter"));
  assert.deepEqual(filtered.counts, { submitted: 5, under_review: 5, approved: 5 }, "status summaries remain scoped to the assigned standard queue, not the current page filters");
  const clamped = await listServiceRequestsPage({ assignedTo: staffA, includePastoral: false, query: prefix, page: 999, pageSize: 10 });
  assert.equal(clamped.page, 2);
  const empty = await listServiceRequestsPage({ assignedTo: staffA, includePastoral: false, query: `${prefix}-missing`, page: 999, pageSize: 10 });
  assert.equal(empty.total, 0);
  assert.equal(empty.page, 1);
  assert.equal(empty.items.length, 0);

  console.log("ADMIN_SERVICE_REQUEST_DATABASE_PAGINATION_PASS: assigned-only scope, pastoral confidentiality, filters, status summaries, stable ordering and page bounds");
} catch (error) {
  console.error("ADMIN_SERVICE_REQUEST_PAGINATION_DB_FAIL:", error instanceof Error ? error.message : String(error));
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
    if (Object.values(leftovers.rows[0]).some((value) => Number(value) !== 0)) cleanupFailures.push("admin service request fixture cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("ADMIN_SERVICE_REQUEST_PAGINATION_DB_CLEANUP_PASS: 45 requests, two members and four temporary users removed and verified");
  } catch (error) { cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error))); }
  await appPool.end();
  await migrationPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("ADMIN_SERVICE_REQUEST_PAGINATION_DB_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
