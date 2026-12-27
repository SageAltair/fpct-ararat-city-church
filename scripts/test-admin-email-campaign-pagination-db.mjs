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
    throw new Error(`Refusing email campaign pagination QA: ${label} connection is not the approved local database role.`);
  }
}

const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const migrationPool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
const { databasePool } = await import("../src/lib/auth/index.ts");
const { listEmailCampaignsPage } = await import("../src/modules/communication/infrastructure/repository.ts");
const suffix = randomUUID().replace(/-/g, "");
const prefix = `QA-EMAIL-CAMPAIGN-PAGINATION-${suffix}`;
const campaignIds = [];
const memberIds = [];
const cleanupFailures = [];
const baseTime = Date.UTC(2999, 0, 1, 12, 0, 0);
const attemptedAt = new Date(baseTime).toISOString();

try {
  const [appIdentity, migrationIdentity] = await Promise.all([
    appPool.query("SELECT current_database() AS db, current_user AS role"),
    migrationPool.query("SELECT current_database() AS db, current_user AS role"),
  ]);
  assert.deepEqual(appIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_app" });
  assert.deepEqual(migrationIdentity.rows[0], { db: "fpct_ararat_city_church_local", role: "fpct_local_migrator" });

  const baseline = await appPool.query("SELECT count(*)::int AS total FROM app.email_campaigns");
  for (let index = 0; index < 6; index += 1) {
    const member = await migrationPool.query(
      "INSERT INTO app.members(member_number,first_name,last_name,membership_status) VALUES($1,$2,'Campaign QA','active') RETURNING id",
      [`QA-EMAIL-CAMPAIGN-${suffix}-${index}`, `Recipient${index}`],
    );
    memberIds.push(member.rows[0].id);
  }

  for (let campaignIndex = 0; campaignIndex < 30; campaignIndex += 1) {
    const createdAt = new Date(baseTime + Math.floor(campaignIndex / 5) * 60_000).toISOString();
    const status = ["sent", "partial", "failed", "queued", "draft"][campaignIndex % 5];
    const campaign = await migrationPool.query(
      `INSERT INTO app.email_campaigns(campaign_number,title,subject,body,audience,status,recipient_count,created_at)
       VALUES($1,$2,$3,'Synthetic local campaign body.','all_members',$4,6,$5::timestamptz) RETURNING id`,
      [`${prefix}-${String(campaignIndex).padStart(3, "0")}`, `${prefix} ${campaignIndex}`, `${prefix} subject ${campaignIndex}`, status, createdAt],
    );
    const campaignId = campaign.rows[0].id;
    campaignIds.push(campaignId);

    const recipientFixtures = [
      { status: "sent", error: null, attemptCount: 2, attemptedAt, updatedAt: new Date(baseTime + 10 * 60_000).toISOString(), sentAt: attemptedAt, deliveredAt: attemptedAt, delayedAt: attemptedAt, bouncedAt: null, complainedAt: null, openedAt: attemptedAt, clickedAt: attemptedAt, failedAt: null },
      { status: "failed", error: "SMTP_FAILURE: synthetic test", attemptCount: 3, attemptedAt: new Date(baseTime + 60_000).toISOString(), updatedAt: new Date(baseTime + 5 * 60_000).toISOString(), sentAt: null, deliveredAt: null, delayedAt: null, bouncedAt: attemptedAt, complainedAt: null, openedAt: null, clickedAt: null, failedAt: attemptedAt },
      { status: "failed", error: "DELIVERY_UNCERTAIN: synthetic test", attemptCount: 1, attemptedAt: new Date(baseTime + 120_000).toISOString(), updatedAt: new Date(baseTime + 4 * 60_000).toISOString(), sentAt: null, deliveredAt: null, delayedAt: null, bouncedAt: null, complainedAt: null, openedAt: null, clickedAt: null, failedAt: attemptedAt },
      { status: "failed", error: "SKIPPED: synthetic test", attemptCount: 0, attemptedAt: null, updatedAt: new Date(baseTime + 3 * 60_000).toISOString(), sentAt: null, deliveredAt: null, delayedAt: null, bouncedAt: null, complainedAt: null, openedAt: null, clickedAt: null, failedAt: null },
      { status: "sending", error: null, attemptCount: 1, attemptedAt: new Date(baseTime + 180_000).toISOString(), updatedAt: new Date().toISOString(), sentAt: null, deliveredAt: null, delayedAt: null, bouncedAt: null, complainedAt: null, openedAt: null, clickedAt: null, failedAt: null },
      { status: "sent", error: null, attemptCount: 1, attemptedAt: new Date(baseTime + 240_000).toISOString(), updatedAt: new Date(baseTime + 2 * 60_000).toISOString(), sentAt: attemptedAt, deliveredAt: null, delayedAt: null, bouncedAt: null, complainedAt: attemptedAt, openedAt: null, clickedAt: null, failedAt: null },
    ];
    for (let recipientIndex = 0; recipientIndex < recipientFixtures.length; recipientIndex += 1) {
      const fixture = recipientFixtures[recipientIndex];
      await migrationPool.query(
        `INSERT INTO app.email_campaign_recipients
          (campaign_id,member_id,recipient_email,status,provider_message_id,error_message,sent_at,created_at,attempted_at,attempt_count,updated_at,delivered_at,delivery_delayed_at,bounced_at,complained_at,opened_at,clicked_at,failed_at)
         VALUES($1,$2,$3,$4,$5,$6,$7::timestamptz,$8::timestamptz,$9::timestamptz,$10,$11::timestamptz,$12::timestamptz,$13::timestamptz,$14::timestamptz,$15::timestamptz,$16::timestamptz,$17::timestamptz,$18::timestamptz)`,
        [
          campaignId,
          memberIds[recipientIndex],
          `qa-${suffix}-${campaignIndex}-${recipientIndex}@example.invalid`,
          fixture.status,
          fixture.status === "sending" ? null : `qa-provider-${suffix}-${campaignIndex}-${recipientIndex}`,
          fixture.error,
          fixture.sentAt,
          createdAt,
          fixture.attemptedAt,
          fixture.attemptCount,
          fixture.updatedAt,
          fixture.deliveredAt,
          fixture.delayedAt,
          fixture.bouncedAt,
          fixture.complainedAt,
          fixture.openedAt,
          fixture.clickedAt,
          fixture.failedAt,
        ],
      );
    }
  }

  const pageOne = await listEmailCampaignsPage(1, 25);
  const pageTwo = await listEmailCampaignsPage(2, 25);
  assert.equal(pageOne.total, baseline.rows[0].total + 30);
  assert.equal(pageOne.page, 1);
  assert.equal(pageOne.pageSize, 25);
  assert.equal(pageOne.items.length, 25);
  assert.equal(pageTwo.page, 2);
  assert.equal(pageTwo.items.length, Math.min(25, pageOne.total - 25));
  const allPages = [];
  for (let page = 1; page <= pageOne.totalPages; page += 1) {
    const result = await listEmailCampaignsPage(page, 25);
    allPages.push(...result.items);
  }
  assert.equal(new Set(allPages.map((campaign) => campaign.id)).size, allPages.length, "campaign pages must not overlap");
  assert.equal(allPages.length, pageOne.total);
  const fixtures = allPages.filter((campaign) => campaignIds.includes(campaign.id));
  assert.equal(fixtures.length, 30, "all temporary campaigns must appear across the complete history");
  for (let index = 1; index < 30; index += 1) {
    const previous = fixtures[index - 1];
    const current = fixtures[index];
    const previousCreated = new Date(previous.created_at).getTime();
    const currentCreated = new Date(current.created_at).getTime();
    assert.ok(previousCreated >= currentCreated, "campaign history must remain newest-first");
    if (previousCreated === currentCreated) assert.ok(previous.id.localeCompare(current.id) > 0, "equal creation times must use descending ID tie-break order");
  }

  const metrics = fixtures.find((campaign) => campaign.id === campaignIds[0]);
  assert.ok(metrics);
  assert.equal(metrics.total_recipient_count, 6);
  assert.equal(metrics.sent_count, 2);
  assert.equal(metrics.delivered_count, 1);
  assert.equal(metrics.delayed_count, 1);
  assert.equal(metrics.bounced_count, 1);
  assert.equal(metrics.complained_count, 1);
  assert.equal(metrics.opened_count, 1);
  assert.equal(metrics.clicked_count, 1);
  assert.equal(metrics.failed_count, 1, "uncertain and skipped deliveries must not count as ordinary failures");
  assert.equal(metrics.skipped_count, 1);
  assert.equal(metrics.uncertain_count, 1);
  assert.equal(metrics.sending_count, 1);
  assert.equal(metrics.attempt_count, 8);
  assert.equal(metrics.latest_delivery_error, "SMTP_FAILURE: synthetic test");
  assert.equal(new Date(metrics.started_at).getTime(), new Date(attemptedAt).getTime());

  const clamped = await listEmailCampaignsPage(999, 25);
  assert.equal(clamped.page, clamped.totalPages);
  const sizeBounded = await listEmailCampaignsPage(1, 500);
  assert.equal(sizeBounded.pageSize, 100);
  assert.ok(sizeBounded.items.length <= 100);
  console.log("EMAIL_CAMPAIGN_DATABASE_PAGINATION_PASS: full history, deterministic pages, recipient delivery metrics, retry/uncertain/skipped classification and page bounds");
} catch (error) {
  console.error("EMAIL_CAMPAIGN_PAGINATION_DB_FAIL:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (campaignIds.length) {
    try { await migrationPool.query("DELETE FROM app.email_campaign_recipients WHERE campaign_id=ANY($1::uuid[])", [campaignIds]); }
    catch (error) { cleanupFailures.push("campaign recipient cleanup: " + (error instanceof Error ? error.message : String(error))); }
    try { await migrationPool.query("DELETE FROM app.email_campaigns WHERE id=ANY($1::uuid[])", [campaignIds]); }
    catch (error) { cleanupFailures.push("campaign cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  if (memberIds.length) {
    try { await migrationPool.query("DELETE FROM app.members WHERE id=ANY($1::uuid[])", [memberIds]); }
    catch (error) { cleanupFailures.push("campaign member cleanup: " + (error instanceof Error ? error.message : String(error))); }
  }
  try {
    const leftovers = await migrationPool.query(
      "SELECT (SELECT count(*) FROM app.email_campaigns WHERE id=ANY($1::uuid[]))::int AS campaigns,(SELECT count(*) FROM app.email_campaign_recipients WHERE campaign_id=ANY($1::uuid[]))::int AS recipients,(SELECT count(*) FROM app.members WHERE id=ANY($2::uuid[]))::int AS members",
      [campaignIds, memberIds],
    );
    if (Object.values(leftovers.rows[0]).some((value) => Number(value) !== 0)) cleanupFailures.push("campaign fixture cleanup left records: " + JSON.stringify(leftovers.rows[0]));
    else console.log("EMAIL_CAMPAIGN_PAGINATION_DB_CLEANUP_PASS: 30 campaigns, 180 recipient rows and six temporary members removed and verified");
  } catch (error) { cleanupFailures.push("campaign cleanup verification: " + (error instanceof Error ? error.message : String(error))); }
  await appPool.end();
  await migrationPool.end();
  await databasePool.end();
  if (cleanupFailures.length) {
    console.error("EMAIL_CAMPAIGN_PAGINATION_DB_CLEANUP_FAIL:", cleanupFailures.join("; "));
    process.exitCode = 1;
  }
}
