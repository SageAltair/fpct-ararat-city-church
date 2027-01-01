import assert from "node:assert/strict";
import { resolveTrustedAuthOrigins } from "../src/lib/auth/trusted-origins";

const deployment = "https://fpct-ararat-city-church-pddargeiv-fpct1.vercel.app";
const branch = "https://fpct-ararat-city-church-git-staging-task-18-email-248cfa-fpct1.vercel.app";

const previewOrigins = resolveTrustedAuthOrigins({
  VERCEL_ENV: "preview",
  VERCEL_URL: "fpct-ararat-city-church-pddargeiv-fpct1.vercel.app",
  VERCEL_BRANCH_URL: "fpct-ararat-city-church-git-staging-task-18-email-248cfa-fpct1.vercel.app",
  BETTER_AUTH_TRUSTED_ORIGINS: "https://portal.example",
});
assert.ok(previewOrigins.includes(deployment), "The unique Vercel deployment origin must be trusted.");
assert.ok(previewOrigins.includes(branch), "The stable Vercel branch origin must remain trusted.");
assert.ok(previewOrigins.includes("https://portal.example"), "Explicitly configured origins must remain trusted.");

const productionOrigins = resolveTrustedAuthOrigins({
  VERCEL_ENV: "production",
  VERCEL_URL: "fpct-ararat-city-church-pddargeiv-fpct1.vercel.app",
  VERCEL_BRANCH_URL: "fpct-ararat-city-church-git-staging-task-18-email-248cfa-fpct1.vercel.app",
});
assert.ok(!productionOrigins.includes(deployment), "Preview deployment origins must never be added in production.");
assert.ok(!productionOrigins.includes(branch), "Preview branch origins must never be added in production.");

const hostileOrigins = resolveTrustedAuthOrigins({
  VERCEL_ENV: "preview",
  VERCEL_URL: "fpct-preview.vercel.app.attacker.example",
  VERCEL_BRANCH_URL: "https://attacker.example",
});
assert.ok(!hostileOrigins.some((origin) => origin.includes("attacker.example")), "Unrelated hostnames must never be trusted.");

const malformedOrigins = resolveTrustedAuthOrigins({
  VERCEL_ENV: "preview",
  VERCEL_URL: "https://user:pass@fpct-preview.vercel.app/path",
  VERCEL_BRANCH_URL: "http://fpct-preview.vercel.app",
});
assert.ok(!malformedOrigins.some((origin) => origin.includes("fpct-preview.vercel.app")), "Credentials, paths, and non-HTTPS origins must be rejected.");

console.log("PASS: preview deployment and branch origins are trusted; production remains restricted; malformed and hostile origins are rejected.");
