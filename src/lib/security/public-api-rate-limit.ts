import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { NextResponse, type NextRequest } from "next/server";
import type { Pool } from "pg";
import { databasePool } from "@/lib/auth";

type Queryable = Pick<Pool, "query">;
type LimitOptions = { scope: string; identifier: string; maxRequests: number; windowSeconds: number; bindToIp?: boolean };
type CounterRow = { request_count: number; retry_after_seconds: number };

function clientIp(request: NextRequest): string | null {
  // Vercel's edge-generated header is the only trusted source. Do not fall
  // back to caller-controlled forwarding headers or guess from request data.
  const value = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (value && isIP(value)) return value;
  // Local development has no Vercel edge. Keep it usable with one shared
  // loopback bucket; never use caller-controlled forwarding headers in prod.
  return process.env.NODE_ENV === "production" ? null : "127.0.0.1";
}

function digest(scope: string, identifier: string, ip: string): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("Public API rate-limit secret is unavailable.");
  return createHmac("sha256", secret).update([scope, identifier, ip].join("\0")).digest("hex");
}

/** Atomically enforces a shared fixed-window limit across application instances. */
export async function enforcePublicApiRateLimit(
  request: NextRequest,
  options: LimitOptions,
  queryable: Queryable = databasePool,
): Promise<NextResponse | null> {
  const ip = clientIp(request);
  if (!ip) {
    return NextResponse.json(
      { error: "This request could not be verified. Please try again later." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!Number.isInteger(options.maxRequests) || options.maxRequests < 1 ||
      !Number.isInteger(options.windowSeconds) || options.windowSeconds < 1 ||
      !options.scope || !options.identifier) throw new Error("Invalid public API rate-limit configuration.");

  try {
    const key = digest(options.scope, options.identifier, options.bindToIp === false ? "contact-global" : ip);
    const result = await queryable.query<CounterRow>(
      `INSERT INTO public_api_rate_limits (key, window_started_at, request_count, expires_at)
       VALUES ($1, now(), 1, now() + interval '48 hours')
       ON CONFLICT (key) DO UPDATE SET
         window_started_at = CASE
           WHEN public_api_rate_limits.window_started_at <= now() - ($3::integer * interval '1 second')
             THEN now()
           ELSE public_api_rate_limits.window_started_at
         END,
         request_count = CASE
           WHEN public_api_rate_limits.window_started_at <= now() - ($3::integer * interval '1 second')
             THEN 1
           ELSE LEAST(public_api_rate_limits.request_count + 1, $2::integer + 1)
         END,
         expires_at = now() + interval '48 hours'
       RETURNING request_count,
         GREATEST(1, CEIL(EXTRACT(EPOCH FROM (window_started_at + ($3::integer * interval '1 second') - now())))::integer) AS retry_after_seconds`,
      [key, options.maxRequests, options.windowSeconds],
    );
    const row = result.rows[0];
    if (!row) throw new Error("Public API rate-limit counter returned no row.");
    if (row.request_count <= options.maxRequests) return null;
    return NextResponse.json(
      { error: "Too many requests. Please wait before trying again." },
      { status: 429, headers: { "Retry-After": String(Math.max(1, row.retry_after_seconds)), "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Public API rate-limit check failed.", error);
    return NextResponse.json(
      { error: "Registration is temporarily unavailable. Please try again later." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
