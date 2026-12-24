export const ANALYTICS_CONSENT_COOKIE = "fpct-analytics-consent";

export function hasAnalyticsConsent(value: unknown): value is "accepted" {
  return value === "accepted";
}
