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
    throw new Error(`Refusing member notification pagination QA: ${label} connection is not the approved local database role.`);
  }
}

const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const migrationPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { auth, databasePool } = await import("../src/lib/auth/index.ts");
const { getMyNotificationsPage, markMyNotificationRead } = await import("../src/modules/communication/infrastructure/repository.ts");
const context = await auth.$context;
const suffix = randomUUID().replace(/-/g, "");
const notificationPrefix = `QA-MEMBER-NOTIFICATION-${suffix}`;
const userIds = [];
const notificationIds = [];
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
      name: `Local QA Notification Member ${index + 1}`,
      email: `qa-member-notification-${suffix}-${index}@example.test`,
      emailVerified: true,
      role: "member",
    });
    userIds.push(user.id);
  }

  const createdAt = "2999-01-01T12:00:00.000Z";
  for (let index = 0; index < 75; index += 1) {
    const ownerIndex = index < 60 ? 0 : 1;
    const localIndex = ownerIndex === 0 ? index : index - 60;
    const readAt = ownerIndex === 0 ? (localIndex % 2 === 0 ? null : "2999-01-01T13:00:00.000Z") : (localIndex < 5 ? null : "2999-01-01T13:00:00.000Z");
    const inserted = await migrationPool.query(
      `INSERT INTO app.notifications(recipient_user_id,title,body,notification_type,link_url,read_at,created_at)
       VALUES($1,$2,'Synthetic local notification body.',$3,'/member', $4::timestamptz,$5::timestamptz) RETURNING id`,
      [
        userIds[ownerIndex],
        `${notificationPrefix} ${String(index).padStart(3, "0")}`,
        ["general", "announcement", "event"][localIndex % 3],
        readAt,
        createdAt,
      ],
    );
    notificationIds.push(inserted.rows[0].id);
  }

  const pageOne = await getMyNotificationsPage(userIds[0], 1, "all", 25);
  const pageTwo = await getMyNotificationsPage(userIds[0], 2, "all", 25);
  const pageThree = await getMyNotificationsPage(userIds[0], 3, "all", 25);
  assert.equal(pageOne.total, 60);
  assert.equal(pageOne.unreadTotal, 30);
  assert.equal(pageOne.page, 1);
  assert.equal(pageOne.pageSize, 25);
  assert.equal(pageOne.items.length, 25);
  assert.equal(pageTwo.items.length, 25);
  assert.equal(pageThree.page, 3);
  assert.equal(pageThree.items.length, 10);
  const allItems = [...pageOne.items, ...pageTwo.items, ...pageThree.items];
  assert.equal(new Set(allItems.map((item) => item.id)).size, 60, "notification pages must not overlap");
  assert.ok(allItems.every((item) => item.title.startsWith(notificationPrefix)));
  for (let index = 1; index < allItems.length; index += 1) {
    assert.ok(allItems[index - 1].id.localeCompare(allItems[index].id) > 0, "equal creation timestamps must use descending ID tie-break order");
  }

  const unreadPageOne = await getMyNotificationsPage(userIds[0], 1, "unread", 25);
  const unreadPageTwo = await getMyNotificationsPage(userIds[0], 2, "unread", 25);
  assert.equal(unreadPageOne.total, 30);
  assert.equal(unreadPageOne.unreadTotal, 30);
  assert.equal(unreadPageOne.items.length, 25);
  assert.equal(unreadPageTwo.items.length, 5);
  assert.ok([...unreadPageOne.items, ...unreadPageTwo.items].every((item) => item.read_at === null));
  const read = await getMyNotificationsPage(userIds[0], 1, "read", 25);
  assert.equal(read.total, 30);
  assert.equal(read.unreadTotal, 30, "unread badge count must remain independent of selected filter");
  assert.ok(read.items.every((item) => item.read_at !== null));

  const secondMember = await getMyNotificationsPage(userIds[1], 1, "all", 25);
  assert.equal(secondMember.total, 15, "second member must see only their own notifications");
  assert.equal(secondMember.unreadTotal, 5);
  assert.equal(secondMember.items.length, 15);
  assert.ok(secondMember.items.every((item) => item.title.startsWith(notificationPrefix)));
  const clamped = await getMyNotificationsPage(userIds[0], 999, "all", 25);
  assert.equal(clamped.page, 3);
  const sizeBounded = await getMyNotificationsPage(userIds[0], 1, "all", 500);
  assert.equal(sizeBounded.pageSize, 100);
  assert.equal(sizeBounded.items.length, 60);
  const invalidFilter = await getMyNotificationsPage(userIds[0], 1, "unexpected", 25);
  assert.equal(invalidFilter.filter, "all");
  assert.equal(invalidFilter.total, 60);
  const empty = await getMyNotificationsPage(`missing-${suffix}`, 999, "all", 25);
  assert.equal(empty.total, 0);
  assert.equal(empty.unreadTotal, 0);
  assert.equal(empty.page, 1);

  const crossRecipientUpdate = await markMyNotificationRead(notificationIds[0], userIds[1]);
  assert.equal(crossRecipientUpdate, null, "a member must not mark another member's notification as read");
  const ownUpdate = await markMyNotificationRead(notificationIds[0], userIds[0]);
  assert.ok(ownUpdate?.id === notificationIds[0], "member can mark their own notification read");
  const afterOwnUpdate = await getMyNotificationsPage(userIds[0], 1, "unread", 25);
  assert.equal(afterOwnUpdate.total, 29);
  assert.equal(afterOwnUpdate.unreadTotal, 29);

  console.log("MEMBER_NOTIFICATION_DATABASE_PAGINATION_PASS: three-page traversal, recipient isolation, unread/read filters, stable ordering, badge counts, page bounds and update ownership");
} catch (error) {
  console.error("MEMBER_NOTIFICATION_PAGINATION_DB_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (notificationIds.length) {
    try { await migrationPool.query("DELETE FROM app.notifications WHERE id=ANY($1::uuid[])", [notificationIds]); }
    catch (error) { cleanupFailures.push("notification cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  for (const userId of userIds) {
    try { await context.internalAdapter.deleteUser(userId); }
    catch (error) { cleanupFailures.push("temporary user cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  try {
    const leftovers = await migrationPool.query(
      'SELECT (SELECT count(*) FROM public."user" WHERE id=ANY($1::text[]))::int AS users,(SELECT count(*) FROM app.notifications WHERE id=ANY($2::uuid[]))::int AS notifications',
      [userIds, notificationIds],
    );
    if (Object.values(leftovers.rows[0]).some((value) => Number(value) !== 0)) cleanupFailures.push("notification fixture cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("MEMBER_NOTIFICATION_PAGINATION_DB_CLEANUP_PASS: 75 notifications and two temporary users removed and verified");
  } catch (error) { cleanupFailures.push("cleanup verification: " + (error instanceof Error ? error.message : String(error))); }
  await appPool.end();
  await migrationPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("MEMBER_NOTIFICATION_PAGINATION_DB_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
