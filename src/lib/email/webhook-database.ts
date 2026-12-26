import { readFileSync } from "node:fs";
import { Pool } from "pg";

const globalForWebhookDatabase = globalThis as typeof globalThis & {
  fpctEmailWebhookPool?: Pool;
};

export function getEmailWebhookDatabasePool(): Pool {
  if (globalForWebhookDatabase.fpctEmailWebhookPool) return globalForWebhookDatabase.fpctEmailWebhookPool;

  const connectionString = process.env.EMAIL_WEBHOOK_DATABASE_URL;
  if (!connectionString) throw new Error("EMAIL_WEBHOOK_DATABASE_URL is required for Resend webhook persistence.");

  const url = new URL(connectionString);
  url.searchParams.delete("sslmode");
  url.searchParams.delete("sslrootcert");

  const caSetting = process.env.DATABASE_SSL_CA?.trim();
  const ca = caSetting
    ? caSetting.includes("-----BEGIN CERTIFICATE-----")
      ? caSetting.replace(/\\n/g, "\n")
      : readFileSync(caSetting, "utf8")
    : undefined;

  const pool = new Pool({
    connectionString: url.toString(),
    max: 2,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    ssl: process.env.DATABASE_SSL === "true"
      ? { ...(ca ? { ca } : {}), rejectUnauthorized: true }
      : false,
  });
  globalForWebhookDatabase.fpctEmailWebhookPool = pool;
  return pool;
}
