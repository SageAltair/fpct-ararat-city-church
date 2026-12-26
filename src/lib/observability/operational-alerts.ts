import type { OperationalEventRecord } from "@/lib/observability/operational-events";

export type OperationalAlertRoute =
  | "infrastructure"
  | "scheduled-operations"
  | "communications"
  | "content-operations";

export type OperationalAlert = {
  schemaVersion: 1;
  event: OperationalEventRecord["event"];
  operation: OperationalEventRecord["operation"];
  service: OperationalEventRecord["service"];
  severity: "critical" | "error";
  route: OperationalAlertRoute;
  deduplicationKey: string;
  deduplicationWindowSeconds: number;
  title: string;
  summary: string;
  occurredAt: string;
};

/**
 * Convert a sanitized operational event into a provider-neutral alert.
 * This function performs no I/O and intentionally accepts no arbitrary
 * payload, request, user, recipient, exception, or provider response data.
 */
export function planOperationalAlert(
  event: OperationalEventRecord,
): OperationalAlert {
  const identity = `${event.event}:${event.operation}`;
  const common = {
    schemaVersion: 1 as const,
    event: event.event,
    operation: event.operation,
    service: event.service,
    deduplicationKey: `fpct-ararat-city-church:${identity}`,
    deduplicationWindowSeconds: 900,
    occurredAt: event.timestamp,
  };

  switch (event.event) {
    case "health_check_failed":
      return {
        ...common,
        severity: "critical",
        route: "infrastructure",
        title: "Church platform dependency unavailable",
        summary:
          event.operation === "database"
            ? "The application database health check failed."
            : "The media storage health check failed.",
      };
    case "scheduled_job_failed":
      return {
        ...common,
        severity: "error",
        route: "scheduled-operations",
        title: "Scheduled church task failed",
        summary: "A scheduled application task did not complete successfully.",
      };
    case "email_webhook_failed":
      return {
        ...common,
        severity: "error",
        route: "communications",
        title: "Email event processing failed",
        summary: "The application could not process an incoming email event.",
      };
    case "email_campaign_delivery_failed":
      return {
        ...common,
        severity: "error",
        route: "communications",
        title: "Email campaign delivery failed",
        summary:
          event.operation === "recipient_attempt"
            ? "At least one campaign delivery attempt failed."
            : "A campaign execution failed before completion.",
      };
    case "media_storage_failed":
      return {
        ...common,
        severity: "error",
        route: "content-operations",
        title: "Media storage operation failed",
        summary: "A media storage operation could not be completed.",
      };
  }
}
