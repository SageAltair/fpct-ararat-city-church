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
  "https://service.local",
  "https://service.internal",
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

const stagingPreview = {
  NODE_ENV: "production",
  FPCT_PUBLIC_APP_URL: "https://fpct-staging.vercel.app",
  FPCT_ALLOW_VERCEL_PREVIEW_EMAIL_LINKS: "true",
  FPCT_VERCEL_PROTECTION_BYPASS: "0123456789abcdef0123456789abcdef",
};
assert.throws(
  () => resolvePublicAppUrl({ ...stagingPreview, FPCT_ALLOW_VERCEL_PREVIEW_EMAIL_LINKS: undefined }),
  /FPCT_PUBLIC_APP_URL/,
  "Vercel preview email links remain blocked unless explicitly enabled.",
);
assert.equal(resolvePublicAppUrl(stagingPreview), "https://fpct-staging.vercel.app");
assert.equal(
  toPublicAppUrl("/reset-password?token=qa-token", stagingPreview),
  "https://fpct-staging.vercel.app/reset-password?token=qa-token&x-vercel-protection-bypass=0123456789abcdef0123456789abcdef&x-vercel-set-bypass-cookie=true",
);
assert.equal(
  toPublicAppUrl("https://another-project.vercel.app/reset-password?token=qa-token", stagingPreview),
  "https://another-project.vercel.app/reset-password?token=qa-token",
  "Never leak the staging bypass secret to a different Vercel project.",
);
assert.throws(
  () => resolvePublicAppUrl({ ...stagingPreview, FPCT_VERCEL_PROTECTION_BYPASS: undefined }),
  /FPCT_PUBLIC_APP_URL/,
  "A preview cannot send email links without a Vercel bypass secret.",
);
assert.equal(
  toPublicAppUrl("/reset-password?token=qa-token", {
    NODE_ENV: "production",
    FPCT_PUBLIC_APP_URL: canonical,
  }),
  canonical + "/reset-password?token=qa-token",
  "Custom-domain production links must not receive a Vercel bypass token.",
);

console.log("PASS public email URL policy: HTTPS custom origin, loopback development, fail-closed production, protected Vercel preview links, and no bypass-token leakage to other hosts.");
