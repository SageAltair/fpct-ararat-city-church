import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_CLOCK_SKEW_SECONDS = 300;
const MAX_SIGNATURE_LENGTH = 4096;
const TRACKED_EVENTS = new Set([
  "email.sent",
  "email.delivered",
  "email.delivery_delayed",
  "email.bounced",
  "email.complained",
  "email.opened",
  "email.clicked",
  "email.failed",
  "email.suppressed",
]);

export type ResendCampaignEvent = {
  type: string;
  created_at?: string;
  data: {
    email_id: string;
    to?: string | string[];
    created_at?: string;
    click?: { link?: string };
    bounce?: { type?: string; subType?: string; message?: string };
    suppressed?: { reason?: string };
  };
};

export type BoundedRawBody =
  | { ok: true; raw: string }
  | { ok: false; status: 400 | 413 };

/** Reads the exact signed bytes while enforcing a hard request-body ceiling. */
export async function readBoundedRawBody(request: Request, maxBytes = 256 * 1024): Promise<BoundedRawBody> {
  if (!Number.isInteger(maxBytes) || maxBytes < 1) throw new Error("A positive body limit is required.");
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    if (!/^\d+$/.test(declaredLength)) return { ok: false, status: 400 };
    if (Number(declaredLength) > maxBytes) return { ok: false, status: 413 };
  }

  const reader = request.body?.getReader();
  if (!reader) return { ok: false, status: 400 };
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, status: 413 };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400 };
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { ok: true, raw: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
  } catch {
    return { ok: false, status: 400 };
  }
}

export function verifyResendWebhook(
  rawBody: string,
  headers: Headers,
  secret: string | undefined,
  nowSeconds = Math.floor(Date.now() / 1000),
): ResendCampaignEvent {
  if (!secret || !secret.startsWith("whsec_")) throw new Error("Webhook verification is not configured.");
  const id = headers.get("svix-id");
  const timestamp = headers.get("svix-timestamp");
  const signatures = headers.get("svix-signature");
  if (!id || id.length > 256 || !timestamp || !signatures || signatures.length > MAX_SIGNATURE_LENGTH || !/^\d+$/.test(timestamp)) {
    throw new Error("Missing or invalid webhook signature headers.");
  }

  const ts = Number(timestamp);
  if (!Number.isSafeInteger(ts) || Math.abs(nowSeconds - ts) > MAX_CLOCK_SKEW_SECONDS) {
    throw new Error("Webhook timestamp is outside the allowed window.");
  }

  let key: Buffer;
  try {
    key = Buffer.from(secret.slice(6), "base64");
  } catch {
    throw new Error("Webhook signing secret is invalid.");
  }
  if (!key.length) throw new Error("Webhook signing secret is invalid.");

  const expected = createHmac("sha256", key).update(id + "." + timestamp + "." + rawBody).digest();
  const valid = signatures.split(" ").some((entry) => {
    const [version, value] = entry.split(",", 2);
    if (version !== "v1" || !value) return false;
    let supplied: Buffer;
    try {
      supplied = Buffer.from(value, "base64");
    } catch {
      return false;
    }
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
  });
  if (!valid) throw new Error("Invalid webhook signature.");

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody) as unknown;
  } catch {
    throw new Error("Invalid webhook JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid webhook payload.");
  const candidate = parsed as Record<string, unknown>;
  const data = candidate.data;
  if (typeof candidate.type !== "string" || !TRACKED_EVENTS.has(candidate.type)
    || !data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Unsupported webhook event.");
  }
  const eventData = data as Record<string, unknown>;
  if (typeof eventData.email_id !== "string" || !eventData.email_id.trim() || eventData.email_id.length > 256) {
    throw new Error("Invalid provider message ID.");
  }
  if (typeof eventData.to !== "string" && !(Array.isArray(eventData.to) && eventData.to.length === 1 && typeof eventData.to[0] === "string")) {
    throw new Error("A single event recipient is required.");
  }
  if (!getResendEventRecipient(eventData.to as string | string[])) throw new Error("Invalid event recipient.");
  if (eventData.created_at !== undefined && typeof eventData.created_at !== "string") throw new Error("Invalid event timestamp.");
  if (candidate.type === "email.bounced" && eventData.bounce === undefined) throw new Error("Bounce metadata is required.");
  if (candidate.type === "email.suppressed" && eventData.suppressed === undefined) throw new Error("Suppression metadata is required.");
  if (eventData.suppressed !== undefined) {
    if (!eventData.suppressed || typeof eventData.suppressed !== "object" || Array.isArray(eventData.suppressed)) throw new Error("Invalid suppression metadata.");
    const suppressed = eventData.suppressed as Record<string, unknown>;
    if (!["previous_bounce", "previous_complaint"].includes(String(suppressed.reason))) throw new Error("Invalid suppression reason.");
  }
  if (eventData.bounce !== undefined) {
    if (!eventData.bounce || typeof eventData.bounce !== "object" || Array.isArray(eventData.bounce)) throw new Error("Invalid bounce metadata.");
    const bounce = eventData.bounce as Record<string, unknown>;
    if (!["Permanent", "Transient", "Undetermined"].includes(String(bounce.type))) throw new Error("Invalid bounce type.");
  }
  if (eventData.suppressed !== undefined && (!eventData.suppressed || typeof eventData.suppressed !== "object" || Array.isArray(eventData.suppressed))) throw new Error("Invalid suppression metadata.");
  if (candidate.created_at !== undefined && typeof candidate.created_at !== "string") throw new Error("Invalid event timestamp.");

  return candidate as unknown as ResendCampaignEvent;
}

export function getResendEventRecipient(value: string | string[] | undefined): string | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (typeof candidate !== "string" || candidate.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate.trim())) return null;
  return candidate.trim().toLowerCase();
}

export function getResendEventOccurredAt(event: ResendCampaignEvent): string {
  const value = event.created_at ?? event.data.created_at;
  if (!value || Number.isNaN(Date.parse(value))) throw new Error("Webhook event has no valid occurrence timestamp.");
  return new Date(value).toISOString();
}

export function getResendClickHost(event: ResendCampaignEvent): string | null {
  const value = event.data.click?.link;
  if (typeof value !== "string" || value.length > 4096) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.hostname.toLowerCase().slice(0, 255);
  } catch {
    return null;
  }
}


export function isPermanentResendBounce(event: ResendCampaignEvent): boolean {
  return event.type === "email.bounced" && event.data.bounce?.type === "Permanent";
}

export function isResendProviderSuppression(event: ResendCampaignEvent): boolean {
  return event.type === "email.suppressed" && event.data.suppressed?.reason === "previous_bounce";
}

export function isResendComplaintSuppression(event: ResendCampaignEvent): boolean {
  return event.type === "email.suppressed" && event.data.suppressed?.reason === "previous_complaint";
}