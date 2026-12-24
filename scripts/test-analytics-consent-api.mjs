import assert from "node:assert/strict";

const baseUrl = process.env.FPCT_BASE_URL ?? "http://localhost:3105";
const payload = {
  eventType: "page_view",
  pagePath: "/sw",
  targetPath: null,
  visitorToken: "00000000-0000-4000-8000-000000000001",
};

async function post(cookie, body = payload) {
  return fetch(new URL("/api/engagement", baseUrl), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}

const anonymous = await post();
assert.equal(anonymous.status, 204, "no consent must be ignored without storing analytics");
const declined = await post("fpct-analytics-consent=declined");
assert.equal(declined.status, 204, "declined consent must be ignored");
const pending = await post("fpct-analytics-consent=pending");
assert.equal(pending.status, 204, "pending consent must be ignored");
const acceptedButInvalid = await post("fpct-analytics-consent=accepted", { ...payload, eventType: "unsupported" });
assert.equal(acceptedButInvalid.status, 422, "accepted consent must proceed to payload validation");
console.log("ANALYTICS_CONSENT_API_PASS: anonymous, declined and pending requests are ignored; accepted requests reach validation");
