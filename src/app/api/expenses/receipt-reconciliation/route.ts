import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { listExpenseReceiptReferences, reconcileQuarantinedExpenseReceipt } from "@/modules/finance/infrastructure/repository";
import { deleteQuarantinedMedia, listQuarantinedMedia, restoreMediaFromQuarantine } from "@/modules/media/infrastructure/storage";

export const runtime = "nodejs";
const minimumAgeMs = 15 * 60 * 1000;
const quarantinePattern = /^(expense-[0-9a-f-]{36}\.(?:pdf|jpg|png|webp))\.([0-9a-f-]{36})\.pending$/i;

async function authorize() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { session: null, response: NextResponse.json({ error: "Authentication required." }, { status: 401 }) };
  if (!(await hasPermission(session.user.id, "expenses", ["update"]))) {
    return { session: null, response: NextResponse.json({ error: "Forbidden." }, { status: 403 }) };
  }
  return { session, response: null };
}

export async function GET() {
  const access = await authorize();
  if (access.response) return access.response;
  try {
    const objects = await listQuarantinedMedia(false);
    const eligible = objects.flatMap((object) => {
      const match = quarantinePattern.exec(object.name);
      return match ? [{ ...object, originalFilename: match[1] }] : [];
    });
    const references = await listExpenseReceiptReferences([...new Set(eligible.map((item) => item.originalFilename))]);
    const byFilename = new Map(references.map((row) => [row.receipt_url, row]));
    const now = Date.now();
    const items = eligible.map((item) => {
      const reference = byFilename.get(item.originalFilename);
      const ageMs = Math.max(0, now - new Date(item.createdAt).getTime());
      return {
        quarantineFilename: item.name,
        originalFilename: item.originalFilename,
        createdAt: item.createdAt,
        ageMinutes: Math.floor(ageMs / 60000),
        expenseNumber: reference?.expense_number ?? null,
        expenseStatus: reference?.status ?? null,
        recommendedAction: reference ? "restore" : "delete",
        eligible: Number.isFinite(ageMs) && ageMs >= minimumAgeMs,
      };
    });
    return NextResponse.json({
      items,
      summary: {
        total: items.length,
        waiting: items.filter((item) => !item.eligible).length,
        restore: items.filter((item) => item.eligible && item.recommendedAction === "restore").length,
        delete: items.filter((item) => item.eligible && item.recommendedAction === "delete").length,
      },
      minimumAgeMinutes: minimumAgeMs / 60000,
    }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    console.error("Expense receipt reconciliation listing failed", error);
    return NextResponse.json({ error: "Could not inspect quarantined receipt files." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const access = await authorize();
  if (access.response) return access.response;
  let body: { quarantineFilename?: unknown; action?: unknown };
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "A JSON object is required." }, { status: 400 });
    }
    body = parsed as { quarantineFilename?: unknown; action?: unknown };
  } catch { return NextResponse.json({ error: "Invalid reconciliation request." }, { status: 400 }); }

  if (typeof body.quarantineFilename !== "string" || typeof body.action !== "string"
    || !["restore", "delete"].includes(body.action)) {
    return NextResponse.json({ error: "Choose a valid recovery action." }, { status: 422 });
  }
  const match = quarantinePattern.exec(body.quarantineFilename);
  if (!match) return NextResponse.json({ error: "Invalid quarantine object name." }, { status: 422 });

  try {
    const objects = await listQuarantinedMedia(false);
    const object = objects.find((item) => item.name === body.quarantineFilename);
    if (!object) return NextResponse.json({ error: "Quarantined file no longer exists." }, { status: 404 });
    const ageMs = Date.now() - new Date(object.createdAt).getTime();
    if (!Number.isFinite(ageMs) || ageMs < minimumAgeMs) {
      return NextResponse.json({ error: "This file is too recent to reconcile. Try again after 15 minutes." }, { status: 409 });
    }

    const originalFilename = match[1];
    const action = body.action as "restore" | "delete";
    await reconcileQuarantinedExpenseReceipt(originalFilename, access.session!.user.id, action, async () => {
      if (action === "restore") await restoreMediaFromQuarantine(originalFilename, object.name, false);
      else await deleteQuarantinedMedia(object.name, false);
    });
    return NextResponse.json({ success: true, action, originalFilename });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "RECEIPT_REFERENCE_MISSING") {
      return NextResponse.json({ error: "The expense no longer references this receipt. Refresh and remove it instead." }, { status: 409 });
    }
    if (code === "RECEIPT_STILL_REFERENCED") {
      return NextResponse.json({ error: "An expense still references this receipt. Refresh and restore it instead." }, { status: 409 });
    }
    console.error("Expense receipt reconciliation action failed", { action: body.action, error });
    return NextResponse.json({ error: "Could not safely reconcile this receipt file." }, { status: 503 });
  }
}
