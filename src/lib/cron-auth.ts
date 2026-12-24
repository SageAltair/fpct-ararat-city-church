import { timingSafeEqual } from "node:crypto";

export type CronAuthorizationFailure = "misconfigured" | "unauthorized";

export function getCronAuthorizationFailure(
  request: Request,
  secret = process.env.CRON_SECRET,
): CronAuthorizationFailure | null {
  if (!secret || Buffer.byteLength(secret, "utf8") < 32 || /\s/.test(secret)) {
    return "misconfigured";
  }

  const authorization = request.headers.get("authorization") ?? "";
  const match = /^Bearer ([^\s]+)$/i.exec(authorization);
  if (!match) return "unauthorized";

  const expected = Buffer.from(secret, "utf8");
  const supplied = Buffer.from(match[1], "utf8");
  if (expected.length !== supplied.length) return "unauthorized";

  return timingSafeEqual(expected, supplied) ? null : "unauthorized";
}

export function isAuthorizedCronRequest(request: Request, secret = process.env.CRON_SECRET): boolean {
  return getCronAuthorizationFailure(request, secret) === null;
}
