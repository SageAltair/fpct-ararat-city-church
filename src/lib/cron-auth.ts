import { timingSafeEqual } from "node:crypto";

export function isAuthorizedCronRequest(request: Request, secret = process.env.CRON_SECRET): boolean {
  if (!secret || secret.length < 32 || /\s/.test(secret)) return false;
  const authorization = request.headers.get("authorization") ?? "";
  const match = /^Bearer ([^\s]+)$/i.exec(authorization);
  if (!match) return false;
  const expected = Buffer.from(secret, "utf8");
  const supplied = Buffer.from(match[1], "utf8");
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}