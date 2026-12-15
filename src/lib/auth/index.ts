import { betterAuth } from "better-auth";
import { admin } from "better-auth/plugins";
import { Pool } from "pg";
import { accessControl, churchRoles } from "./permissions";
import { sendChurchEmail, escapeEmailHtml } from "@/lib/email/resend";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required to initialize authentication.");
}
if (!process.env.BETTER_AUTH_SECRET || process.env.BETTER_AUTH_SECRET.length < 32) {
  throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters.");
}

export const databasePool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : false,
});

const isProduction = process.env.NODE_ENV === "production";

export const auth = betterAuth({
  appName: "FPCT Ararat City Church",
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  secret: process.env.BETTER_AUTH_SECRET,
  database: databasePool,
  trustedOrigins: [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    ...(process.env.BETTER_AUTH_TRUSTED_ORIGINS?.split(",").map((origin) => origin.trim()).filter(Boolean) ?? []),
  ],
  emailAndPassword: {
    enabled: true,
    disableSignUp: process.env.ALLOW_INITIAL_SIGNUP !== "true",
    minPasswordLength: 12,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
    requireEmailVerification: true,
    sendResetPassword: async ({ user, url }) => {
      await sendChurchEmail({ to: user.email, subject: "Set your FPCT Ararat City Church portal password", html: `<p>Hello ${escapeEmailHtml(user.name)},</p><p>Use the secure link below to set or reset your church portal password.</p><p><a href="${url}">Set password</a></p><p>If you did not request this, ignore this email.</p>`, text: "Hello " + user.name + ". Set your church portal password using this link: " + url });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendChurchEmail({ to: user.email, subject: "Verify your FPCT Ararat City Church portal email", html: `<p>Hello ${escapeEmailHtml(user.name)},</p><p>Verify your email address to activate your church portal account.</p><p><a href="${url}">Verify email address</a></p>`, text: "Hello " + user.name + ". Verify your email address: " + url });
    },
  },
  session: {
    expiresIn: 60 * 60 * 12,
    updateAge: 60 * 60,
    cookieCache: { enabled: false },
  },
  advanced: {
    useSecureCookies: isProduction,
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      secure: isProduction,
    },
  },
  rateLimit: {
    enabled: true,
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

export type AuthSession = typeof auth.$Infer.Session;
