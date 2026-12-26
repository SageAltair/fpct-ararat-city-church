import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createEmailUnsubscribeToken,
  extractEmailUnsubscribeMemberId,
  verifyEmailUnsubscribeToken,
} from "../src/lib/email/unsubscribe";

const memberId = "2f0c2c8d-9f7a-4b15-8d1e-7a1234567890";
const email = "Member@Example.org";
const secret = "test-only-email-unsubscribe-secret-with-32-plus-characters";
const token = createEmailUnsubscribeToken(memberId, email, secret);

assert.equal(extractEmailUnsubscribeMemberId(token, secret), memberId);
assert.equal(verifyEmailUnsubscribeToken(token, email, secret), memberId);
assert.ok(!token.includes(memberId), "unsubscribe token must not expose the member ID");
assert.notEqual(createEmailUnsubscribeToken(memberId, email, secret), token, "tokens use a fresh nonce");
assert.equal(verifyEmailUnsubscribeToken(token, "changed@example.org", secret), null);
assert.equal(verifyEmailUnsubscribeToken(token, email, secret + "-rotated"), null);
assert.equal(verifyEmailUnsubscribeToken(token + "x", email, secret), null);
assert.equal(extractEmailUnsubscribeMemberId("not-a-token"), null);
assert.throws(() => createEmailUnsubscribeToken(memberId, email, "short"), /at least 32/);

const unsubscribeRoute = readFileSync("src/app/api/email/unsubscribe/route.ts", "utf8");
assert.ok(unsubscribeRoute.includes('export async function GET(request: Request)'));
assert.ok(unsubscribeRoute.includes('export async function POST(request: Request)'));
assert.ok(unsubscribeRoute.includes('application/x-www-form-urlencoded'));
assert.ok(unsubscribeRoute.includes('List-Unsubscribe") !== "One-Click"'));
assert.ok(unsubscribeRoute.includes("email_communications_consent = false"));
assert.ok(unsubscribeRoute.includes("member.email_consent_revoked_by_unsubscribe"));
const delivery = readFileSync("src/modules/communication/application/deliver-email-campaign.ts", "utf8");
assert.ok(delivery.includes('"List-Unsubscribe"'));
assert.ok(delivery.includes('"List-Unsubscribe-Post"'));
assert.ok(delivery.includes("createEmailUnsubscribeUrl"));
console.log("PASS: opaque authenticated unsubscribe token, member/email binding, secret rotation, POST-only one-click action and List-Unsubscribe headers.");
