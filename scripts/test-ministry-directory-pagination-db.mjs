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
    throw new Error(`Refusing ministry directory QA: ${label} connection is not the approved local database role.`);
  }
}

const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const migrationPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const { listMinistriesPage } = await import("../src/modules/ministries/infrastructure/repository.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA Ministry Pagination ${suffix}`;
const ministryIds = [];
const cleanupFailures = [];
let memberId = null;
let userId = null;
let leaderMinistryId = null;

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    migrationPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const user = await context.internalAdapter.createUser({
    name: "Local QA Ministry Pagination Leader",
    email: `qa-ministry-directory-${suffix}@example.test`,
    emailVerified: true,
    role: "ministry_leader",
  });
  userId = user.id;
  const member = await migrationPool.query(
    "INSERT INTO app.members(member_number,auth_user_id,first_name,last_name,membership_status) VALUES($1,$2,'Pagination','Leader','active') RETURNING id",
    [`QA-MINISTRY-PAGINATION-${suffix}`, userId],
  );
  memberId = member.rows[0].id;

  for (let index = 0; index < 50; index += 1) {
    const inserted = await migrationPool.query(
      "INSERT INTO app.ministries(name,status) VALUES($1,'active') RETURNING id",
      [`${prefix} ${String(index).padStart(3, "0")}`],
    );
    ministryIds.push(inserted.rows[0].id);
    if (index === 0) leaderMinistryId = inserted.rows[0].id;
  }
  const inactive = await migrationPool.query(
    "INSERT INTO app.ministries(name,status) VALUES($1,'inactive') RETURNING id",
    [`${prefix} 900 inactive`],
  );
  ministryIds.push(inactive.rows[0].id);
  const archived = await migrationPool.query(
    "INSERT INTO app.ministries(name,status) VALUES($1,'archived') RETURNING id",
    [`${prefix} 999 archived`],
  );
  ministryIds.push(archived.rows[0].id);
  await migrationPool.query(
    "INSERT INTO app.ministry_assignments(ministry_id,member_id,assignment_role,status) VALUES($1,$2,'leader','active')",
    [leaderMinistryId, memberId],
  );

  const pageOne = await listMinistriesPage(`  ${prefix}  `, undefined, 1);
  const pageTwo = await listMinistriesPage(prefix, undefined, 2);
  const pageThree = await listMinistriesPage(prefix, undefined, 3);
  assert.equal(pageOne.total, 51, "active and inactive ministries must be included while archived ministries are excluded");
  assert.equal(pageOne.page, 1);
  assert.equal(pageOne.pageSize, 24);
  assert.equal(pageOne.items.length, 24);
  assert.equal(pageTwo.items.length, 24);
  assert.equal(pageThree.items.length, 3);
  const allItems = [...pageOne.items, ...pageTwo.items, ...pageThree.items];
  const allIds = allItems.map((ministry) => ministry.id);
  assert.equal(new Set(allIds).size, 51, "ministry pages must not overlap");
  assert.equal(allItems.filter((ministry) => ministryIds.includes(ministry.id)).length, 51);
  assert.ok(allItems.slice(0, 50).every((ministry) => ministry.status === "active"), "active ministries must sort before inactive ministries");
  assert.equal(allItems[50].status, "inactive");
  assert.ok(allItems.every((ministry) => ministry.status !== "archived"));
  assert.ok(allItems.slice(0, 50).every((ministry, index, rows) => index === 0 || rows[index - 1].name.localeCompare(ministry.name) <= 0), "active ministries must sort by name");

  const clamped = await listMinistriesPage(prefix, undefined, 999);
  assert.equal(clamped.page, 3, "requested page must clamp to the final page");
  const leaderScoped = await listMinistriesPage(prefix, userId, 1);
  assert.equal(leaderScoped.total, 1, "ministry leaders must see only active assigned ministries");
  assert.equal(leaderScoped.items.length, 1);
  assert.equal(leaderScoped.items[0].id, leaderMinistryId);
  assert.equal(leaderScoped.items[0].member_count, 1);
  assert.match(leaderScoped.items[0].leader_name, /Pagination Leader/);
  const unassigned = await listMinistriesPage(prefix, `unassigned-${userId}`, 1);
  assert.equal(unassigned.total, 0, "unassigned users must not see unrelated ministries");

  console.log("MINISTRY_DIRECTORY_DATABASE_PAGINATION_PASS: three-page traversal, active/inactive/archive rules, stable ordering, clamping and leader assignment isolation");
} catch (error) {
  console.error("MINISTRY_DIRECTORY_PAGINATION_DB_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (leaderMinistryId && memberId) {
    try { await migrationPool.query("DELETE FROM app.ministry_assignments WHERE ministry_id=$1 AND member_id=$2", [leaderMinistryId, memberId]); }
    catch (error) { cleanupFailures.push("assignment cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (memberId) {
    try { await migrationPool.query("DELETE FROM app.members WHERE id=$1", [memberId]); }
    catch (error) { cleanupFailures.push("member cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (ministryIds.length) {
    try { await migrationPool.query("DELETE FROM app.ministries WHERE id=ANY($1::uuid[])", [ministryIds]); }
    catch (error) { cleanupFailures.push("ministry cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (userId) {
    try { await context.internalAdapter.deleteUser(userId); }
    catch (error) { cleanupFailures.push("temporary leader cleanup: " + (error instanceof Error ? error.message : String(error))); }
    try {
      const leftovers = await migrationPool.query(
        'SELECT (SELECT count(*) FROM public."user" WHERE id=$1)::int AS users, (SELECT count(*) FROM app.members WHERE auth_user_id=$1)::int AS members, (SELECT count(*) FROM app.ministries WHERE name LIKE $2)::int AS ministries',
        [userId, `${prefix}%`],
      );
      if (leftovers.rows[0].users || leftovers.rows[0].members || leftovers.rows[0].ministries) cleanupFailures.push("temporary ministry fixture cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    } catch (error) { cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error))); }
  }
  await appPool.end();
  await migrationPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("MINISTRY_DIRECTORY_PAGINATION_DB_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  } else {
    console.log(`MINISTRY_DIRECTORY_PAGINATION_DB_CLEANUP_PASS: ${ministryIds.length} ministries, temporary member and user removed and verified`);
  }
}
