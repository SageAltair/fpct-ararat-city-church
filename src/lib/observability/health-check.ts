import { recordOperationalFailure, type OperationalFailure, type OperationalEventRecord } from "@/lib/observability/operational-events";

type OperationalFailureRecorder = (input: OperationalFailure) => OperationalEventRecord | Promise<OperationalEventRecord>;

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
): Promise<HealthStatus> {
  const [database, mediaStorage] = await Promise.all([
    checkDatabase().then(() => true).catch(async () => {
      await recordFailure({ event: "health_check_failed", operation: "database" });
      return false;
    }),
    checkMediaStorage().catch(async () => {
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
