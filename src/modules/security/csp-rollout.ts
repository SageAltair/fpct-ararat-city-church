export type CspMode = "off" | "report-only" | "enforce";

export function resolveCspMode(environment: {
  vercelEnv?: string;
  gitBranch?: string;
  configuredMode?: string;
}): CspMode {
  if (environment.vercelEnv !== "preview") return "off";
  if (
    environment.gitBranch === "staging/task-18-email-campaign-audit" &&
    environment.configuredMode === "enforce"
  ) {
    return "enforce";
  }
  return "report-only";
}
