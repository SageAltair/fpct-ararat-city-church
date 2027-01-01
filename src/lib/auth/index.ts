import { readFileSync } from "node:fs";
import { betterAuth } from "better-auth";
import { admin } from "better-auth/plugins";
import { Pool } from "pg";
import { accessControl, churchRoles } from "./permissions";
import { resolveTrustedAuthOrigins } from "./trusted-origins";
import { findPublicSecretEnvironmentVariables, isSecureAuthDeployment, isStrongServerSecret } from "./security-config";
import { sendChurchEmail, escapeEmailHtml, emailDeliveryConfigured } from "@/lib/email/resend";
import { resolvePublicAppUrl, toPublicAppUrl } from "@/lib/public-app-url";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required to initialize authentication.");
}
const publicSecretVariables = findPublicSecretEnvironmentVariables(process.env);
if (publicSecretVariables.length) {
  throw new Error("Server-only secrets must never use NEXT_PUBLIC_: " + publicSecretVariables.join(", "));
}
const authSecret = process.env.BETTER_AUTH_SECRET;
if (!isStrongServerSecret(authSecret)) {
  throw new Error("BETTER_AUTH_SECRET must contain at least 32 non-whitespace characters.");
}

// Remove URL-level SSL options because node-postgres gives them precedence over
// the explicit SSL object and can silently discard the supplied CA certificate.
const databaseConnectionUrl = new URL(process.env.DATABASE_URL);
databaseConnectionUrl.searchParams.delete("sslmode");
databaseConnectionUrl.searchParams.delete("sslrootcert");

const databaseSslEnabled = process.env.DATABASE_SSL === "true";
const databaseSslCaSetting = process.env.DATABASE_SSL_CA?.trim();
const databaseSslCa = databaseSslCaSetting
  ? databaseSslCaSetting.includes("-----BEGIN CERTIFICATE-----")
    ? databaseSslCaSetting.replace(/\\n/g, "\n")
    : readFileSync(databaseSslCaSetting, "utf8")
  : undefined;
// Next.js development can evaluate server modules in separate route bundles and
// re-evaluate them during HMR. Keep one bounded pool per Node.js process so each
// route does not open its own set of session-pooler connections.
const globalForDatabase = globalThis as typeof globalThis & { fpctDatabasePool?: Pool };
export const databasePool = globalForDatabase.fpctDatabasePool ?? new Pool({
  connectionString: databaseConnectionUrl.toString(),
  max: 5,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 5_000,
  ssl: databaseSslEnabled
    ? {
        ...(databaseSslCa ? { ca: databaseSslCa } : {}),
        rejectUnauthorized: true,
      }
    : false,
});
globalForDatabase.fpctDatabasePool = databasePool;

const isProduction = process.env.NODE_ENV === "production";
const isSecureDeployment = isSecureAuthDeployment({ vercelEnv: process.env.VERCEL_ENV });
const useDatabaseRateLimitStorage = isProduction || process.env.FPCT_AUTH_RATE_LIMIT_STORAGE === "database";

export const auth = betterAuth({
  appName: "FPCT Ararat City Church",
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  secret: authSecret,
  database: databasePool,
  trustedOrigins: resolveTrustedAuthOrigins(),
  emailAndPassword: {
    enabled: true,
    // Public sign-up is still controlled by ALLOW_INITIAL_SIGNUP. When enabled,
    // the database hook below independently restricts HTTP sign-ups to active,
    // unlinked church members. Internal bootstrap calls remain available.
    disableSignUp: process.env.ALLOW_INITIAL_SIGNUP !== "true",
    minPasswordLength: 12,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
    requireEmailVerification: true,
    // A valid password-reset token proves control of the mailbox. This also
    // completes church-issued invitations without pre-verifying the address.
    onPasswordReset: async ({ user }) => {
      await databasePool.query('UPDATE public."user" SET "emailVerified"=true WHERE id=$1', [user.id]);
    },
    sendResetPassword: async ({ user, token }) => {
      // Protected Vercel staging links carry a deployment-only bypass query so
      // the recipient can reach the reset form from a fresh browser session.
      const setupUrl = new URL("/reset-password", resolvePublicAppUrl());
      setupUrl.searchParams.set("token", token);
      const url = toPublicAppUrl(setupUrl.toString());
      await sendChurchEmail({ to: user.email, subject: "Set your FPCT Ararat City Church portal password", html: `<p>Hello ${escapeEmailHtml(user.name)},</p><p>Use the secure link below to set or reset your church portal password.</p><p><a href="${url}">Set password</a></p><p>If you did not request this, ignore this email.</p>`, text: "Hello " + user.name + ". Set your church portal password using this link: " + url });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      const verificationUrl = new URL(toPublicAppUrl(url));
      const callbackUrl = verificationUrl.searchParams.get("callbackURL");
      if (callbackUrl) verificationUrl.searchParams.set("callbackURL", toPublicAppUrl(callbackUrl));
      const safeUrl = verificationUrl.toString();
      await sendChurchEmail({
        to: user.email,
        subject: "Verify your FPCT Ararat City Church portal email",
        html: "<p>Hello " + escapeEmailHtml(user.name) + ",</p><p>Verify your email address to activate your church portal account.</p><p><a href=\"" + safeUrl + "\">Verify email address</a></p>",
        text: "Hello " + user.name + ". Verify your email address: " + safeUrl,
      });
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user, context) => {
          // Only guard public HTTP sign-ups. Trusted server-side provisioning
          // (for example the first super-admin bootstrap) remains separate.
          if (!context?.request || !context.path?.endsWith("/sign-up/email")) return;
          const email = typeof user.email === "string" ? user.email.trim().toLowerCase() : "";
          if (!email || email.length > 254) return false;
          // Do not create a public member account that cannot receive its
          // verification link. Internal invitation provisioning is unaffected.
          if (!emailDeliveryConfigured()) return false;
          try {
            resolvePublicAppUrl();
          } catch {
            return false;
          }
          const eligible = await databasePool.query(
            "SELECT id FROM app.members WHERE lower(trim(email))=$1 AND membership_status='active' AND deleted_at IS NULL AND auth_user_id IS NULL LIMIT 2",
            [email],
          );
          if (eligible.rowCount !== 1) return false;
          return { data: { ...user, email, role: "member" } };
        },
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 12,
    updateAge: 60 * 60,
    cookieCache: { enabled: false },
  },
  advanced: {
    useSecureCookies: isSecureDeployment,
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureDeployment,
    },
  },
  rateLimit: {
    enabled: true,
    // Shared PostgreSQL counters keep limits consistent across server instances.
    // The matching table is created by migration 0051_shared_auth_rate_limits.sql.
    storage: useDatabaseRateLimitStorage ? "database" : "memory",
    modelName: "rateLimit",
    window: 60,
    max: 10,
  },
  plugins: [
    admin({
      ac: accessControl,
      roles: churchRoles,
      defaultRole: "member",
      // User/session administration and role assignment are reserved for the super administrator.
      adminRoles: ["super_admin"],
    }),
  ],
});
