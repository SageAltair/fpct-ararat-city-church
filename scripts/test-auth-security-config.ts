import assert from "node:assert/strict";
import {
  findPublicSecretEnvironmentVariables,
  isSecureAuthDeployment,
  isStrongServerSecret,
} from "../src/lib/auth/security-config";
import { resolveTrustedAuthOrigins } from "../src/lib/auth/trusted-origins";

assert.equal(isSecureAuthDeployment({ vercelEnv: "preview" }), true);
assert.equal(isSecureAuthDeployment({ vercelEnv: "production" }), true);
assert.equal(isSecureAuthDeployment({ vercelEnv: "development" }), false);
assert.equal(isSecureAuthDeployment({}), false);

const strongSecret = "Q7m!pL2v#N9xR4k@B6sW1zF%8cT3hJ5u";
assert.equal(isStrongServerSecret(strongSecret), true);
assert.equal(isStrongServerSecret("short"), false);
assert.equal(isStrongServerSecret("a".repeat(32)), false);
assert.equal(isStrongServerSecret("replace-with-at-least-32-random-characters"), false);
assert.equal(isStrongServerSecret("a".repeat(16) + " " + "b".repeat(16)), false);
assert.equal(isStrongServerSecret(undefined), false);

assert.deepEqual(
  findPublicSecretEnvironmentVariables({
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "public-anon-key",
    NEXT_PUBLIC_BETTER_AUTH_SECRET: "must-not-be-public",
    NEXT_PUBLIC_DATABASE_URL: "must-not-be-public",
    NEXT_PUBLIC_DATABASE_MIGRATION_URL: "must-not-be-public",
    NEXT_PUBLIC_RESEND_API_KEY: "must-not-be-public",
    NEXT_PUBLIC_SMTP_PASS: "must-not-be-public",
    DATABASE_URL: "server-only",
  }),
  [
    "NEXT_PUBLIC_BETTER_AUTH_SECRET",
    "NEXT_PUBLIC_DATABASE_URL",
    "NEXT_PUBLIC_DATABASE_MIGRATION_URL",
    "NEXT_PUBLIC_RESEND_API_KEY",
    "NEXT_PUBLIC_SMTP_PASS",
  ],
);

const stableStagingOrigin = "https://fpct-ararat-city-church-fpct1.vercel.app";
const branchOrigin = "https://fpct-ararat-city-church-git-staging-task-18-email-248cfa-fpct1.vercel.app";
const previewOrigins = resolveTrustedAuthOrigins({
  VERCEL_ENV: "preview",
  VERCEL_URL: "fpct-unique-deployment.vercel.app",
  VERCEL_BRANCH_URL: "fpct-branch.vercel.app",
  BETTER_AUTH_URL: branchOrigin,
  FPCT_PUBLIC_APP_URL: stableStagingOrigin,
  BETTER_AUTH_TRUSTED_ORIGINS: branchOrigin,
});
assert.ok(previewOrigins.includes(stableStagingOrigin), "configured stable staging URL must be trusted");
assert.ok(previewOrigins.includes(branchOrigin), "configured branch URL must remain trusted");
assert.ok(previewOrigins.includes("https://fpct-unique-deployment.vercel.app"), "unique preview URL must remain trusted");
assert.ok(previewOrigins.includes("https://fpct-branch.vercel.app"), "stable branch URL must remain trusted");

const productionOrigins = resolveTrustedAuthOrigins({
  VERCEL_ENV: "production",
  VERCEL_URL: "fpct-preview.vercel.app",
  VERCEL_BRANCH_URL: "fpct-branch.vercel.app",
  BETTER_AUTH_URL: "https://fpct-production.example.org",
});
assert.ok(productionOrigins.includes("https://fpct-production.example.org"));
assert.ok(!productionOrigins.includes("https://fpct-preview.vercel.app"), "production must not trust preview deployment metadata");
assert.ok(!productionOrigins.includes("https://fpct-branch.vercel.app"), "production must not trust preview branch metadata");

const rejectedOrigins = resolveTrustedAuthOrigins({
  FPCT_PUBLIC_APP_URL: "http://192.168.1.10:3000",
  BETTER_AUTH_TRUSTED_ORIGINS: "https://good.example.org, http://192.168.1.20:3000",
});
assert.ok(!rejectedOrigins.includes("http://192.168.1.10:3000"), "private HTTP origins must be rejected");
assert.ok(!rejectedOrigins.includes("http://192.168.1.20:3000"), "private HTTP trusted origins must be rejected");
assert.ok(rejectedOrigins.includes("https://good.example.org"));

console.log("Auth security configuration and trusted origins: PASS");
