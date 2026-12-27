import { config } from "dotenv";
import { Pool } from "pg";
import assert from "node:assert/strict";
import { planOperationalAlert } from "../src/lib/observability/operational-alerts";
import { listOperationalAlertIncidents, recordOperationalAlert, markOperationalAlertNotified, resolveOperationalAlert } from "../src/lib/observability/operational-alert-repository";
import { persistOperationalFailure } from "../src/lib/observability/operational-events";
import type { OperationalEventRecord, OperationalFailure } from "../src/lib/observability/operational-events";

config({ path: ".env.local" });
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required.");
const target = new URL(connectionString);
if (!["127.0.0.1", "::1", "localhost"].includes(target.hostname)
  || target.pathname !== "/fpct_ararat_city_church_local"
  || decodeURIComponent(target.username) !== "fpct_local_app") {
  throw new Error("Refusing to run operational alert DB tests outside the local FPCT test database/runtime role.");
}

const pool = new Pool({ connectionString, max: 1 });

function event(eventName: OperationalFailure["event"], operation: OperationalFailure["operation"], timestamp = new Date().toISOString()): OperationalEventRecord {
  return {
    schemaVersion: 1,
    timestamp,
    service: "fpct-ararat-city-church",
    severity: "error",
    event: eventName,
    operation,
  };
}

async function main() {
  const client = await pool.connect();
  try {
    const identity = await client.query("SELECT current_database() AS database, current_user AS role");
    assert.equal(identity.rows[0].database, "fpct_ararat_city_church_local");
    assert.equal(identity.rows[0].role, "fpct_local_app");
    const privileges = await client.query(`
      SELECT has_table_privilege(current_user,'app.operational_alert_incidents','SELECT') AS can_select,
        has_table_privilege(current_user,'app.operational_alert_incidents','INSERT') AS can_insert,
        has_table_privilege(current_user,'app.operational_alert_incidents','UPDATE') AS can_update,
        has_table_privilege(current_user,'app.operational_alert_incidents','DELETE') AS can_delete
    `);
    assert.deepEqual(privileges.rows[0], { can_select: true, can_insert: true, can_update: true, can_delete: false });
    const table = await client.query("SELECT to_regclass('app.operational_alert_incidents') IS NOT NULL AS exists");
    assert.equal(table.rows[0].exists, true, "migration 0047 must be applied to the local test database");

    await client.query("BEGIN");
    try {
      const persistedRecord = await persistOperationalFailure(
        { event: "health_check_failed", operation: "database" },
        client,
      );
      const planned = planOperationalAlert(persistedRecord);
      const firstRows = await client.query(
        "SELECT id, status, occurrence_count, first_seen_at, last_seen_at, resolved_at FROM app.operational_alert_incidents WHERE deduplication_key=$1",
        [planned.deduplicationKey],
      );
      assert.equal(firstRows.rowCount, 1, "the event logger must persist through the runtime repository");
      const first = firstRows.rows[0];
      assert.equal(first.status, "open");
      assert.equal(Number(first.occurrence_count), 1);
      assert.equal(first.resolved_at, null);

      const duplicate = await recordOperationalAlert(client, {
        ...planned,
        occurredAt: new Date(Date.now() + 1_000).toISOString(),
      });
      assert.equal(duplicate.id, first.id, "repeated key must reuse the same durable incident");
      assert.equal(duplicate.occurrenceCount, 2);
      assert.equal(new Date(duplicate.firstSeenAt).toISOString(), new Date(first.first_seen_at).toISOString());
      assert.ok(Date.parse(duplicate.lastSeenAt) >= Date.parse(first.last_seen_at));
      assert.equal(duplicate.notificationEligible, true, "eligibility is observational until a send is confirmed");

      await client.query("UPDATE app.operational_alert_incidents SET notification_claimed_at=clock_timestamp() WHERE id=$1", [first.id]);
      assert.equal(await markOperationalAlertNotified(client, first.id, "test-provider-message-id"), true);
      assert.equal(await markOperationalAlertNotified(client, first.id, "test-provider-message-id"), false, "notification cooldown must be durable");
      const suppressed = await recordOperationalAlert(client, planned);
      assert.equal(suppressed.id, first.id);
      assert.equal(suppressed.occurrenceCount, 3);
      assert.equal(suppressed.notificationEligible, false);

      await client.query(
        "UPDATE app.operational_alert_incidents SET last_notified_at = clock_timestamp() - interval '16 minutes' WHERE id=$1",
        [first.id],
      );
      const eligibleAgain = await recordOperationalAlert(client, planned);
      assert.equal(eligibleAgain.notificationEligible, true, "cooldown expiry must allow a later notification");

      assert.equal(await resolveOperationalAlert(client, planned.deduplicationKey), true);
      assert.equal(await resolveOperationalAlert(client, planned.deduplicationKey), false);
      const reopened = await recordOperationalAlert(client, planned);
      assert.equal(reopened.id, first.id);
      assert.equal(reopened.status, "open");
      assert.equal(reopened.resolvedAt, null);
      assert.equal(reopened.occurrenceCount, 5);

      const separate = await recordOperationalAlert(
        client,
        planOperationalAlert(event("health_check_failed", "media_storage")),
      );
      assert.notEqual(separate.id, first.id, "different operations must remain separate incidents");
      assert.equal(separate.occurrenceCount, 1);

      const openPage = await listOperationalAlertIncidents(client, "open", 1, 1);
      assert.equal(openPage.total, 2, "open incident list must count all matching records");
      assert.equal(openPage.page, 1);
      assert.equal(openPage.incidents.length, 1, "incident history must enforce the requested page size");
      assert.equal(openPage.incidents[0].status, "open");
      const allPage = await listOperationalAlertIncidents(client, "all", 1, 25);
      assert.equal(allPage.total, 2, "all filter must include open and resolved records");
      assert.equal(allPage.incidents.length, 2);
      const resolvedPage = await listOperationalAlertIncidents(client, "resolved", 1, 25);
      assert.equal(resolvedPage.total, 0, "resolved filter must not include open incidents");

      const actor = await client.query<{ id: string }>(`SELECT id FROM public."user" WHERE role='super_admin' ORDER BY id LIMIT 1`);
      assert.equal(actor.rowCount, 1, "local database fixture must have a super-admin actor for the audit insert test");
      await client.query(
        "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'operational_alert.resolved','operational_alert',$2,$3::jsonb)",
        [actor.rows[0].id, first.id, JSON.stringify({ event: "health_check_failed", operation: "database" })],
      );
      const audit = await client.query("SELECT action,resource,resource_id FROM app.audit_log WHERE resource_id=$1 AND action='operational_alert.resolved'", [first.id]);
      assert.equal(audit.rowCount, 1, "runtime role must be able to write a resolution audit event");

      const stored = await client.query(
        "SELECT event_name, operation, deduplication_key, occurrence_count, last_provider_message_id FROM app.operational_alert_incidents WHERE id=$1",
        [first.id],
      );
      assert.deepEqual(stored.rows[0], {
        event_name: "health_check_failed",
        operation: "database",
        deduplication_key: "fpct-ararat-city-church:health_check_failed:database",
        occurrence_count: "5",
        last_provider_message_id: "test-provider-message-id",
      });
      const columns = await client.query(
        "SELECT column_name FROM information_schema.columns WHERE table_schema='app' AND table_name='operational_alert_incidents'",
      );
      const columnNames = columns.rows.map((row: { column_name: string }) => row.column_name);
      for (const forbidden of ["recipient_email", "member_id", "request_body", "provider_payload", "exception_text", "token"]) {
        assert.equal(columnNames.includes(forbidden), false, `incident table must not store ${forbidden}`);
      }

      await client.query("ROLLBACK");
      console.log("PASS local database identity and migration guard");
      console.log("PASS application runtime role can select/insert/update but cannot delete incidents");
      console.log("PASS operational failure logger persists through the application runtime role");
      console.log("PASS stable-key upsert reuses incidents and increments occurrence history");
      console.log("PASS durable notification cooldown and cooldown expiry");
      console.log("PASS incident resolution and automatic reopening on recurrence");
      console.log("PASS distinct operations remain separate incidents");
      console.log("PASS open/resolved/all incident filters, deterministic pagination and page-size enforcement");
      console.log("PASS application runtime role can write the resolution audit event");
      console.log("PASS persisted schema excludes recipient/member/request/provider/exception/token payload columns");
      console.log("PASS all test rows rolled back; no lasting fixture data remains");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    client.release();
  }
}

void main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
