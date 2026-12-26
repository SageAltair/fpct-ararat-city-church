import type { PoolClient } from "pg";
import type { OperationalAlert } from "@/lib/observability/operational-alerts";

export type OperationalAlertIncident = {
  id: string;
  deduplicationKey: string;
  event: OperationalAlert["event"];
  operation: OperationalAlert["operation"];
  route: OperationalAlert["route"];
  severity: OperationalAlert["severity"];
  firstSeenAt: string;
  lastSeenAt: string;
  occurrenceCount: number;
  status: "open" | "resolved";
  resolvedAt: string | null;
  lastNotifiedAt: string | null;
  notificationEligible: boolean;
};

type IncidentRow = {
  id: string;
  deduplication_key: string;
  event_name: OperationalAlert["event"];
  operation: OperationalAlert["operation"];
  route: OperationalAlert["route"];
  severity: OperationalAlert["severity"];
  first_seen_at: Date | string;
  last_seen_at: Date | string;
  occurrence_count: string | number;
  status: "open" | "resolved";
  resolved_at: Date | string | null;
  last_notified_at: Date | string | null;
  notification_eligible: boolean;
};

export type OperationalAlertStatusFilter = "open" | "resolved" | "all";

function toIncident(row: IncidentRow): OperationalAlertIncident {
  return {
    id: row.id,
    deduplicationKey: row.deduplication_key,
    event: row.event_name,
    operation: row.operation,
    route: row.route,
    severity: row.severity,
    firstSeenAt: new Date(row.first_seen_at).toISOString(),
    lastSeenAt: new Date(row.last_seen_at).toISOString(),
    occurrenceCount: Number(row.occurrence_count),
    status: row.status,
    resolvedAt: row.resolved_at ? new Date(row.resolved_at).toISOString() : null,
    lastNotifiedAt: row.last_notified_at ? new Date(row.last_notified_at).toISOString() : null,
    notificationEligible: row.notification_eligible,
  };
}

/** Return a bounded, deterministic incident history for the super-admin console. */
export async function listOperationalAlertIncidents(
  client: Pick<PoolClient, "query">,
  status: OperationalAlertStatusFilter,
  requestedPage = 1,
  requestedPageSize = 25,
): Promise<{ incidents: OperationalAlertIncident[]; total: number; page: number; pageSize: number }> {
  const pageSize = Number.isInteger(requestedPageSize) ? Math.min(Math.max(requestedPageSize, 1), 100) : 25;
  const countResult = await client.query<{ total: number }>(
    status === "all"
      ? "SELECT count(*)::int AS total FROM app.operational_alert_incidents"
      : "SELECT count(*)::int AS total FROM app.operational_alert_incidents WHERE status=$1",
    status === "all" ? [] : [status],
  );
  const total = Number(countResult.rows[0]?.total ?? 0);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Number.isInteger(requestedPage) ? Math.min(Math.max(requestedPage, 1), pageCount) : 1;
  const values: unknown[] = status === "all" ? [pageSize, (page - 1) * pageSize] : [status, pageSize, (page - 1) * pageSize];
  const result = await client.query<IncidentRow>(
    `SELECT id, deduplication_key, event_name, operation, route, severity,
       first_seen_at, last_seen_at, occurrence_count, status, resolved_at, last_notified_at,
       (status = 'open' AND (last_notified_at IS NULL OR last_notified_at <= clock_timestamp() - interval '15 minutes'))
         AS notification_eligible
     FROM app.operational_alert_incidents
     ${status === "all" ? "" : "WHERE status=$1"}
     ORDER BY CASE WHEN status='open' THEN 0 ELSE 1 END, last_seen_at DESC, id DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );
  return { incidents: result.rows.map(toIncident), total, page, pageSize };
}

/**
 * Persist an allowlisted alert as one durable incident per stable event/operation key.
 * Concurrent occurrences are serialized by the unique key's PostgreSQL upsert.
 * This records incident state only; it does not send or claim an external notification.
 */
export async function recordOperationalAlert(
  client: Pick<PoolClient, "query">,
  alert: OperationalAlert,
): Promise<OperationalAlertIncident> {
  const occurredAt = new Date(alert.occurredAt);
  if (!Number.isFinite(occurredAt.getTime())) throw new Error("Operational alert timestamp is invalid.");
  if (alert.deduplicationWindowSeconds < 1 || alert.deduplicationWindowSeconds > 86_400) {
    throw new Error("Operational alert deduplication window is invalid.");
  }

  const result = await client.query<IncidentRow>(
    `INSERT INTO app.operational_alert_incidents
       (deduplication_key, event_name, operation, route, severity, first_seen_at, last_seen_at)
     VALUES ($1, $2, $3, $4, $5, $6, $6)
     ON CONFLICT (deduplication_key) DO UPDATE
       SET last_seen_at = GREATEST(app.operational_alert_incidents.last_seen_at, EXCLUDED.last_seen_at),
           occurrence_count = app.operational_alert_incidents.occurrence_count + 1,
           status = 'open',
           resolved_at = NULL,
           updated_at = clock_timestamp()
     RETURNING id, deduplication_key, event_name, operation, route, severity,
       first_seen_at, last_seen_at, occurrence_count, status, resolved_at, last_notified_at,
       (last_notified_at IS NULL OR last_notified_at <= clock_timestamp() - ($7::integer * interval '1 second'))
         AS notification_eligible`,
    [
      alert.deduplicationKey,
      alert.event,
      alert.operation,
      alert.route,
      alert.severity,
      occurredAt,
      alert.deduplicationWindowSeconds,
    ],
  );

  const row = result.rows[0];
  if (!row) throw new Error("Operational alert incident could not be persisted.");
  return toIncident(row);
}

/** Mark a notification as sent only after the external provider confirms delivery. */
export async function markOperationalAlertNotified(
  client: Pick<PoolClient, "query">,
  incidentId: string,
  deduplicationWindowSeconds = 900,
): Promise<boolean> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(incidentId)) {
    throw new Error("Operational alert incident ID is invalid.");
  }
  if (!Number.isInteger(deduplicationWindowSeconds) || deduplicationWindowSeconds < 1 || deduplicationWindowSeconds > 86_400) {
    throw new Error("Operational alert deduplication window is invalid.");
  }

  const result = await client.query(
    `UPDATE app.operational_alert_incidents
       SET last_notified_at = clock_timestamp(), updated_at = clock_timestamp()
     WHERE id = $1
       AND status = 'open'
       AND (last_notified_at IS NULL
         OR last_notified_at <= clock_timestamp() - ($2::integer * interval '1 second'))
     RETURNING id`,
    [incidentId, deduplicationWindowSeconds],
  );
  return result.rowCount === 1;
}

/** Resolve an open incident by its stable key; a later occurrence reopens it. */
export async function resolveOperationalAlert(
  client: Pick<PoolClient, "query">,
  deduplicationKey: string,
): Promise<boolean> {
  if (!/^fpct-ararat-city-church:[a-z_]+:[a-z0-9_]+$/.test(deduplicationKey) || deduplicationKey.length > 256) {
    throw new Error("Operational alert deduplication key is invalid.");
  }
  const result = await client.query(
    `UPDATE app.operational_alert_incidents
       SET status = 'resolved', resolved_at = clock_timestamp(), updated_at = clock_timestamp()
     WHERE deduplication_key = $1 AND status = 'open'
     RETURNING id`,
    [deduplicationKey],
  );
  return result.rowCount === 1;
}
