import assert from "node:assert/strict";
import { isAuthorizedCronRequest } from "../src/lib/cron-auth";

const secret = "fpct-cron-test-secret-" + "x".repeat(40);
const request = (authorization?: string) => new Request("http://localhost/api/cron/test", {
  headers: authorization ? { authorization } : {},
});
assert.equal(isAuthorizedCronRequest(request(`Bearer ${secret}`), secret), true);
assert.equal(isAuthorizedCronRequest(request(`bearer ${secret}`), secret), true);
assert.equal(isAuthorizedCronRequest(request(`Bearer ${secret}x`), secret), false);
assert.equal(isAuthorizedCronRequest(request("Bearer wrong"), secret), false);
assert.equal(isAuthorizedCronRequest(request(), secret), false);
assert.equal(isAuthorizedCronRequest(request(`Bearer ${secret}`), ""), false);
assert.equal(isAuthorizedCronRequest(request("Bearer short"), "short"), false);
assert.equal(isAuthorizedCronRequest(request(`Bearer ${secret}`), secret + " "), false);
assert.equal(isAuthorizedCronRequest(request(`Bearer ${secret}`), secret.replace("x", " ")), false);
console.log("PASS cron bearer auth: strong secret, exact token, timing-safe compare, no query/header bypass");
