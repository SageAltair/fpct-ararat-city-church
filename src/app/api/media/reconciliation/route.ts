import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { findQuarantinedMediaReference } from "@/modules/media/application/media-reference-matching";
import { listMediaReferences, recordMediaQuarantineReconciliation } from "@/modules/media/infrastructure/repository";
import { deleteQuarantinedMedia, listQuarantinedMedia, mediaStorageBackend, restoreMediaFromQuarantine } from "@/modules/media/infrastructure/storage";

export const runtime = "nodejs";
const minimumAgeMs = 15 * 60 * 1000;
const quarantinePattern = /^([0-9a-f-]{36}\.(?:jpg|png|webp|gif|mp3|wav|ogg|mp4|webm|pdf))\.([0-9a-f-]{36})\.pending$/i;

async function authorize() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { userId: null, response: NextResponse.json({ error: "Authentication required." }, { status: 401 }) };
  if (!(await hasPermission(session.user.id, "media", ["delete"]))) {
    return { userId: null, response: NextResponse.json({ error: "Forbidden." }, { status: 403 }) };
  }
  return { userId: session.user.id, response: null };
}

async function scan() {
  const backend = mediaStorageBackend();
  const [publicObjects, privateObjects] = await Promise.all([listQuarantinedMedia(true), listQuarantinedMedia(false)]);
  const objects = [
    ...(backend === "supabase" ? publicObjects.map((item) => ({ ...item, isPublic: true })) : []),
    ...privateObjects.map((item) => ({ ...item, isPublic: false })),
  ].flatMap((item) => {
    const match = quarantinePattern.exec(item.name);
    return match ? [{ ...item, originalFilename: match[1] }] : [];
  });
  const references = await listMediaReferences([...new Set(objects.map((item) => item.originalFilename))]);
  const now = Date.now();
  return objects.map((item) => {
    const reference = findQuarantinedMediaReference(references, item.originalFilename, item.isPublic, backend);
    const ageMs = now - new Date(item.createdAt).getTime();
    return {
      quarantineFilename: item.name,
      originalFilename: item.originalFilename,
      isPublic: item.isPublic,
      createdAt: item.createdAt,
      ageMinutes: Number.isFinite(ageMs) ? Math.max(0, Math.floor(ageMs / 60000)) : 0,
      referenced: Boolean(reference),
      eligible: Number.isFinite(ageMs) && ageMs >= minimumAgeMs,
      recommendedAction: reference ? "restore" as const : "delete" as const,
    };
  });
}

export async function GET() {
  const access = await authorize();
  if (access.response) return access.response;
  try {
    const items = await scan();
    return NextResponse.json({ items, minimumAgeMinutes: minimumAgeMs / 60000 }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    console.error("Media quarantine inspection failed", error);
    return NextResponse.json({ error: "Could not inspect quarantined media." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const access = await authorize();
  if (access.response) return access.response;
  let body: { quarantineFilename?: unknown; action?: unknown };
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return NextResponse.json({ error: "A JSON object is required." }, { status: 400 });
    body = parsed as { quarantineFilename?: unknown; action?: unknown };
  } catch { return NextResponse.json({ error: "Invalid recovery request." }, { status: 400 }); }
  if (typeof body.quarantineFilename !== "string" || (body.action !== "restore" && body.action !== "delete")) {
    return NextResponse.json({ error: "Choose a valid recovery action." }, { status: 422 });
  }
  const match = quarantinePattern.exec(body.quarantineFilename);
  if (!match) return NextResponse.json({ error: "Invalid quarantine object name." }, { status: 422 });
  try {
    const items = await scan();
    const item = items.find((candidate) => candidate.quarantineFilename === body.quarantineFilename);
    if (!item) return NextResponse.json({ error: "Quarantined media no longer exists." }, { status: 404 });
    if (!item.eligible) return NextResponse.json({ error: "Wait until the quarantine item is at least 15 minutes old." }, { status: 409 });
    if ((item.referenced && body.action !== "restore") || (!item.referenced && body.action !== "delete")) {
      return NextResponse.json({ error: "The media reference changed. Refresh the recovery list and use its recommended action." }, { status: 409 });
    }
    if (body.action === "restore") await restoreMediaFromQuarantine(item.originalFilename, item.quarantineFilename, item.isPublic);
    else await deleteQuarantinedMedia(item.quarantineFilename, item.isPublic);
    let auditWarning = false;
    try { await recordMediaQuarantineReconciliation(access.userId!, item.originalFilename, body.action); }
    catch (error) { auditWarning = true; console.error("Media quarantine recovery audit failed", error); }
    return NextResponse.json({ success: true, action: body.action, auditWarning });
  } catch (error) {
    console.error("Media quarantine recovery failed", { action: body.action, error });
    return NextResponse.json({ error: "Media recovery failed. Refresh the list before retrying." }, { status: 503 });
  }
}
