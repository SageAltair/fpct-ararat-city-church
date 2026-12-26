import assert from "node:assert/strict";
import { resolvePublicAppUrl, toPublicAppUrl } from "../src/lib/public-app-url";

const canonical = "https://portal.fpct.example";
assert.equal(resolvePublicAppUrl({
  FPCT_PUBLIC_APP_URL: canonical,
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  BETTER_AUTH_URL: "http://localhost:3000",
}), canonical);

assert.equal(resolvePublicAppUrl({
  FPCT_PUBLIC_APP_URL: "http://portal.fpct.example",
  NEXT_PUBLIC_SITE_URL: canonical,
}), canonical);

for (const blocked of [
  "http://localhost:3000",
  "https://localhost",
  "https://127.0.0.1",
  "https://192.168.1.20",
  "https://fpct-preview.vercel.app",
  "https://fpct.vercel.app",
  "http://portal.fpct.example",
]) {
  assert.throws(
    () => resolvePublicAppUrl({
      FPCT_PUBLIC_APP_URL: blocked,
      NEXT_PUBLIC_APP_URL: "http://localhost:3000",
      BETTER_AUTH_URL: "http://localhost:3000",
    }),
    /FPCT_PUBLIC_APP_URL/,
    `Unsafe outbound origin must be rejected: ${blocked}`,
  );
}

const localDevelopment = {
  NODE_ENV: "development",
  BETTER_AUTH_URL: "http://localhost:3000",
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
};
assert.equal(resolvePublicAppUrl(localDevelopment), "http://localhost:3000");
assert.equal(
  toPublicAppUrl("http://localhost:3000/reset-password?token=qa-token", localDevelopment),
  "http://localhost:3000/reset-password?token=qa-token",
);
assert.throws(
  () => resolvePublicAppUrl({ ...localDevelopment, NODE_ENV: "production" }),
  /FPCT_PUBLIC_APP_URL/,
  "Production must continue rejecting loopback reset origins.",
);
assert.throws(
  () => resolvePublicAppUrl({
    NODE_ENV: "development",
    BETTER_AUTH_URL: "http://192.168.1.20:3000",
  }),
  /FPCT_PUBLIC_APP_URL/,
  "Development reset emails must not target private LAN addresses.",
);

assert.equal(
  toPublicAppUrl("http://localhost:3001/reset-password?token=qa-token&callbackURL=%2Fmember", {
    FPCT_PUBLIC_APP_URL: canonical,
  }),
  canonical + "/reset-password?token=qa-token&callbackURL=%2Fmember",
);
assert.equal(
  toPublicAppUrl("/verify-email?token=qa-token", { FPCT_PUBLIC_APP_URL: canonical }),
  canonical + "/verify-email?token=qa-token",
);

console.log("PASS public email URL policy: HTTPS custom origin accepted; production localhost/private/preview origins rejected; development loopback reset links accepted; LAN origins rejected.");
