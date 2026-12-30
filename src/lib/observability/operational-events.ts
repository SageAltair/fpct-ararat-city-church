import { planOperationalAlert } from "@/lib/observability/operational-alerts";
import { recordOperationalAlert, resolveOperationalAlert } from "@/lib/observability/operational-alert-repository";
import type { PoolClient } from "pg";

export type OperationalFailure =
  | {
      event: "scheduled_job_failed";
      operation:
        | "monthly_church_reports"
        | "visitor_follow_up_daily"
        | "analytics_retention_daily"
        | "event_waitlist_hourly";
    }
  | {
      event: "email_webhook_failed";
      operation: "database_connect" | "persist_event";
    }
  | {
      event: "email_campaign_delivery_failed";
      operation: "recipient_attempt" | "campaign_execution";
    }
  | {
      event: "media_storage_failed";
      operation: "upload" | "download" | "quarantine" | "restore" | "delete" | "visibility" | "listing";
    }
  | {
      event: "health_check_failed";
      operation: "database" | "media_storage";
    };

export type OperationalHealthRecovery = {
  event: "health_check_failed";
  operation: "database" | "media_storage";
};

export type OperationalEventRecord = {
  schemaVersion: 1;
  timestamp: string;
  service: "fpct-ararat-city-church";
  severity: "error";
  event: OperationalFailure["event"];
  operation: OperationalFailure["operation"];
};

/**
 * Emit an allowlisted operational event.
 *
 * Deliberately accepts no Error, request, user, recipient, payload, SQL, or
 * provider response fields. Those objects can contain member or pastoral data,
 * credentials, email addresses, tokens, and raw webhook contents.
 */
export function recordOperationalFailure(input: OperationalFailure): OperationalEventRecord {
  const record: OperationalEventRecord = {
    schemaVersion: 1,
    timestamp: new Date().toISOString(),
    service: "fpct-ararat-city-church",
    severity: "error",
    event: input.event,
    operation: input.operation,
  };

  console.error(JSON.stringify(record));
  return record;
}

/**
 * Emit the safe log event and persist its deduplicated incident record.
 * Persistence is best-effort so an observability failure never replaces the
 * original application failure. The raw error/request/provider data is never accepted.
 */
export async function persistOperationalFailure(
  input: OperationalFailure,
  clientOverride?: Pick<PoolClient, "query">,
): Promise<OperationalEventRecord> {
  const record = recordOperationalFailure(input);
  try {
    if (clientOverride) {
      await recordOperationalAlert(clientOverride, planOperationalAlert(record));
    } else {
      const { databasePool } = await import("@/lib/auth");
      const client = await databasePool.connect();
      try {
        await recordOperationalAlert(client, planOperationalAlert(record));
      } finally {
        client.release();
      }
    }
  } catch {
    console.error(JSON.stringify({
      event: "operational_alert_persistence_failed",
      operation: "record_incident",
      service: "fpct-ararat-city-church",
    }));
  }
  return record;
}

/** Resolve a dependency incident only after its corresponding health probe succeeds. */
export async function resolveOperationalRecovery(input: OperationalHealthRecovery): Promise<void> {
  try {
    const { databasePool } = await import("@/lib/auth");
    const client = await databasePool.connect();
    try {
      await resolveOperationalAlert(
        client,
        `fpct-ararat-city-church:${input.event}:${input.operation}`,
      );
    } finally {
      client.release();
    }
  } catch {
    // Recovery bookkeeping must never turn a successful dependency probe into a failed health check.
    console.error(JSON.stringify({
      event: "operational_alert_resolution_failed",
      operation: "resolve_incident",
      dependency: input.operation,
      service: "fpct-ararat-city-church",
    }));
  }
}
