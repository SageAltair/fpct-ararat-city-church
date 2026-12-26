import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { resolvePublicAppUrl } from "@/lib/public-app-url";

const MEMBER_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOKEN_MAX_LENGTH = 512;

type UnsubscribePayload = { memberId: string; email: string };

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function encryptionKey(secret: string): Buffer {
  return createHash("sha256").update(secret, "utf8").digest();
}

function decodeToken(token: string, secret: string): UnsubscribePayload | null {
  if (typeof token !== "string" || token.length > TOKEN_MAX_LENGTH) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || !parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part))) return null;

  try {
    const iv = Buffer.from(parts[0], "base64url");
    const tag = Buffer.from(parts[1], "base64url");
    const ciphertext = Buffer.from(parts[2], "base64url");
    if (iv.length !== 12 || tag.length !== 16 || ciphertext.length < 2 || ciphertext.length > 384) return null;

    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(secret), iv);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    const payload = JSON.parse(plaintext) as Partial<UnsubscribePayload>;
    if (typeof payload.memberId !== "string" || !MEMBER_ID_PATTERN.test(payload.memberId)
      || typeof payload.email !== "string" || payload.email.length > 320
      || normalizeEmail(payload.email) !== payload.email) return null;
    return { memberId: payload.memberId, email: payload.email };
  } catch {
    return null;
  }
}

/** Opaque, authenticated token. Secret rotation or an email change invalidates it. */
export function createEmailUnsubscribeToken(
  memberId: string,
  email: string,
  secret = process.env.EMAIL_UNSUBSCRIBE_SECRET,
): string {
  if (!secret || secret.length < 32) throw new Error("EMAIL_UNSUBSCRIBE_SECRET must contain at least 32 characters.");
  const normalizedEmail = normalizeEmail(email);
  if (!MEMBER_ID_PATTERN.test(memberId) || !normalizedEmail || normalizedEmail.length > 320) {
    throw new Error("A valid member and email are required.");
  }

  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(secret), iv);
  const plaintext = Buffer.from(JSON.stringify({ memberId, email: normalizedEmail }), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return [iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ciphertext.toString("base64url")].join(".");
}

export function extractEmailUnsubscribeMemberId(
  token: string,
  secret = process.env.EMAIL_UNSUBSCRIBE_SECRET,
): string | null {
  if (!secret || secret.length < 32) return null;
  return decodeToken(token, secret)?.memberId ?? null;
}

export function verifyEmailUnsubscribeToken(
  token: string,
  email: string,
  secret = process.env.EMAIL_UNSUBSCRIBE_SECRET,
): string | null {
  if (!secret || secret.length < 32) return null;
  const payload = decodeToken(token, secret);
  if (!payload || !email || payload.email !== normalizeEmail(email)) return null;
  return payload.memberId;
}

export function isEmailUnsubscribeConfigured(
  secret = process.env.EMAIL_UNSUBSCRIBE_SECRET,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (!secret || secret.length < 32) return false;
  try {
    resolvePublicAppUrl(env);
    return true;
  } catch {
    return false;
  }
}

export function createEmailUnsubscribeUrl(memberId: string, email: string): string {
  const token = createEmailUnsubscribeToken(memberId, email);
  const url = new URL("/api/email/unsubscribe", resolvePublicAppUrl());
  url.searchParams.set("token", token);
  return url.toString();
}
