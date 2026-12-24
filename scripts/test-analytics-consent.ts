import assert from "node:assert/strict";
import { ANALYTICS_CONSENT_COOKIE, hasAnalyticsConsent } from "../src/modules/website/application/analytics-consent";

assert.equal(ANALYTICS_CONSENT_COOKIE, "fpct-analytics-consent");
assert.equal(hasAnalyticsConsent("accepted"), true);
assert.equal(hasAnalyticsConsent("declined"), false);
assert.equal(hasAnalyticsConsent("pending"), false);
assert.equal(hasAnalyticsConsent(undefined), false);
assert.equal(hasAnalyticsConsent(null), false);
console.log("ANALYTICS_CONSENT_PASS: only explicit accepted choice enables analytics");
