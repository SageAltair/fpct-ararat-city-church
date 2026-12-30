import {
  recordOperationalFailure,
  type OperationalFailure,
  type OperationalEventRecord,
  type OperationalHealthRecovery,
} from "@/lib/observability/operational-events";

type OperationalFailureRecorder = (input: OperationalFailure) => OperationalEventRecord | Promise<OperationalEventRecord>;
type OperationalRecoveryRecorder = (input: OperationalHealthRecovery) => void | Promise<void>;

async function attemptRecovery(
  recorder: OperationalRecoveryRecorder,
  input: OperationalHealthRecovery,
): Promise<void> {
  try {
    await recorder(input);
  } catch {
    // Incident bookkeeping is best-effort and must not misreport a healthy dependency.
    console.error(JSON.stringify({
      event: "operational_alert_resolution_failed",
      operation: "resolve_incident",
      dependency: input.operation,
      service: "fpct-ararat-city-church",
    }));
  }
}

export type HealthStatus = {
  status: "ok" | "degraded";
  application: "fpct-ararat-city-church";
  database: "connected" | "unavailable";
  mediaStorage: "available" | "unavailable";
  httpStatus: 200 | 503;
};

/**
 * Evaluate dependency probes independently. Probe functions are injected so
 * failure handling can be tested without contacting a real database/storage.
 */
export async function evaluateHealthChecks(
  checkDatabase: () => Promise<unknown>,
  checkMediaStorage: () => Promise<boolean>,
  recordFailure: OperationalFailureRecorder = recordOperationalFailure,
  recordRecovery: OperationalRecoveryRecorder = () => undefined,
): Promise<HealthStatus> {
  const [database, mediaStorage] = await Promise.all([
    checkDatabase().then(async () => {
      await attemptRecovery(recordRecovery, { event: "health_check_failed", operation: "database" });
      return true;
    }).catch(async () => {
      await recordFailure({ event: "health_check_failed", operation: "database" });
      return false;
    }),
    checkMediaStorage().then(async (available) => {
      if (available) {
        await attemptRecovery(recordRecovery, { event: "health_check_failed", operation: "media_storage" });
      }
      return available;
    }).catch(async () => {
      await recordFailure({ event: "health_check_failed", operation: "media_storage" });
      return false;
    }),
  ]);

  const healthy = database && mediaStorage;
  return {
    status: healthy ? "ok" : "degraded",
    application: "fpct-ararat-city-church",
    database: database ? "connected" : "unavailable",
    mediaStorage: mediaStorage ? "available" : "unavailable",
    httpStatus: healthy ? 200 : 503,
  };
}
