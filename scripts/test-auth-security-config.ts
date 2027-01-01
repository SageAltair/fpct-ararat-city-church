import assert from "node:assert/strict";
import {
  findPublicSecretEnvironmentVariables,
  isSecureAuthDeployment,
  isStrongServerSecret,
} from "../src/lib/auth/security-config";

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

console.log("Auth security configuration: PASS (HTTPS preview cookies, non-placeholder server secret, no public secret variables)");
