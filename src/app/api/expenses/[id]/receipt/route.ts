import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { matchesFileSignature } from "@/lib/security/file-signature";
import { getExpenseReceipt, updateExpenseReceipt } from "@/modules/finance/infrastructure/repository";
import {
  deleteMediaObject,
  deleteQuarantinedMedia,
  moveMediaToQuarantine,
  readMediaFile,
  restoreMediaFromQuarantine,
  saveMediaFile,
} from "@/modules/media/infrastructure/storage";

export const runtime = "nodejs";
const receiptTypes: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const maxReceiptBytes = 10 * 1024 * 1024;
const receiptPattern = /^expense-[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/i;

async function authorize(action: "read" | "update") {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { session: null, response: NextResponse.json({ error: "Authentication required." }, { status: 401 }) };
  if (!(await hasPermission(session.user.id, "expenses", [action]))) {
    return { session: null, response: NextResponse.json({ error: "Forbidden." }, { status: 403 }) };
  }
  return { session, response: null };
}

async function paramsId(context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) ? id : null;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await authorize("read");
  if (access.response) return access.response;
  const id = await paramsId(context);
  if (!id) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const expense = await getExpenseReceipt(id);
  if (!expense?.receipt_url || !receiptPattern.test(expense.receipt_url)) {
    return NextResponse.json({ error: "Receipt not found." }, { status: 404 });
  }
  try {
    const bytes = await readMediaFile(expense.receipt_url, false);
    const extension = expense.receipt_url.split(".").pop();
    const mime = extension === "pdf" ? "application/pdf" : extension === "png" ? "image/png" : extension === "webp" ? "image/webp" : "image/jpeg";
    const body = new Uint8Array(bytes.byteLength);
    body.set(bytes);
    return new NextResponse(body, { headers: {
      "content-type": mime,
      "content-length": String(bytes.length),
      "content-disposition": `attachment; filename="${expense.receipt_url}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    } });
  } catch {
    return NextResponse.json({ error: "Receipt file is unavailable." }, { status: 404 });
  }
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const access = await authorize("update");
  if (access.response) return access.response;
  const id = await paramsId(context);
  if (!id) return NextResponse.json({ error: "Not found." }, { status: 404 });

  let form: FormData;
  try { form = await request.formData(); }
  catch { return NextResponse.json({ error: "Invalid receipt upload." }, { status: 400 }); }
  const candidate = form.get("receipt");
  if (!(candidate instanceof File) || candidate.size === 0) {
    return NextResponse.json({ error: "Choose a receipt file." }, { status: 422 });
  }
  const extension = receiptTypes[candidate.type];
  if (!extension || candidate.size > maxReceiptBytes) {
    return NextResponse.json({ error: "Receipt must be a PDF, JPG, PNG or WEBP file up to 10 MB." }, { status: 422 });
  }

  let bytes: Buffer;
  try { bytes = Buffer.from(await candidate.arrayBuffer()); }
  catch { return NextResponse.json({ error: "Could not read the receipt file." }, { status: 422 }); }
  if (!matchesFileSignature(candidate.type, bytes)) {
    return NextResponse.json({ error: "Receipt contents do not match the selected file type." }, { status: 422 });
  }

  const filename = `expense-${randomUUID()}.${extension}`;
  let previousFilename: string | null = null;
  let quarantineFilename: string | null = null;
  let oldMoved = false;
  try {
    await saveMediaFile(filename, bytes, candidate.type, false);
    const current = await getExpenseReceipt(id);
    previousFilename = current?.receipt_url && receiptPattern.test(current.receipt_url) ? current.receipt_url : null;

    if (previousFilename) {
      quarantineFilename = `${previousFilename}.${randomUUID()}.pending`;
      oldMoved = await moveMediaToQuarantine(previousFilename, quarantineFilename, false);
      if (!oldMoved) throw new Error("RECEIPT_STORAGE_MISSING");
    }

    const updated = await updateExpenseReceipt(id, access.session!.user.id, filename, previousFilename);
    if (!updated) throw new Error("EXPENSE_RECEIPT_NOT_EDITABLE");

    if (oldMoved && quarantineFilename) {
      try { await deleteQuarantinedMedia(quarantineFilename, false); }
      catch (cleanupError) {
        console.error("Expense receipt replacement cleanup pending", { expenseId: id, cleanupError });
        return NextResponse.json({ receiptUrl: filename, cleanupPending: true });
      }
    }
    return NextResponse.json({ receiptUrl: filename, replaced: Boolean(previousFilename) });
  } catch (error) {
    if (oldMoved && previousFilename && quarantineFilename) {
      await restoreMediaFromQuarantine(previousFilename, quarantineFilename, false).catch((restoreError) =>
        console.error("Could not restore prior expense receipt", { expenseId: id, restoreError }),
      );
    }
    await deleteMediaObject(filename, false).catch((cleanupError) =>
      console.error("Could not remove unreferenced replacement receipt", { expenseId: id, cleanupError }),
    );
    if (error instanceof Error && error.message === "EXPENSE_RECEIPT_NOT_EDITABLE") {
      return NextResponse.json({ error: "Receipts can only be changed while an expense is awaiting approval." }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not safely replace the receipt. The existing receipt was preserved where possible." }, { status: 503 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await authorize("update");
  if (access.response) return access.response;
  const id = await paramsId(context);
  if (!id) return NextResponse.json({ error: "Not found." }, { status: 404 });

  let previousFilename: string | null = null;
  let quarantineFilename: string | null = null;
  let moved = false;
  try {
    const current = await getExpenseReceipt(id);
    previousFilename = current?.receipt_url && receiptPattern.test(current.receipt_url) ? current.receipt_url : null;
    if (!previousFilename) return NextResponse.json({ error: "Receipt not found." }, { status: 404 });

    quarantineFilename = `${previousFilename}.${randomUUID()}.pending`;
    moved = await moveMediaToQuarantine(previousFilename, quarantineFilename, false);
    if (!moved) throw new Error("RECEIPT_STORAGE_MISSING");

    const updated = await updateExpenseReceipt(id, access.session!.user.id, null, previousFilename);
    if (!updated) throw new Error("EXPENSE_RECEIPT_NOT_EDITABLE");

    try { await deleteQuarantinedMedia(quarantineFilename, false); }
    catch (cleanupError) {
      console.error("Expense receipt removal cleanup pending", { expenseId: id, cleanupError });
      return NextResponse.json({ removed: true, cleanupPending: true });
    }
    return NextResponse.json({ removed: true });
  } catch (error) {
    if (moved && previousFilename && quarantineFilename) {
      await restoreMediaFromQuarantine(previousFilename, quarantineFilename, false).catch((restoreError) =>
        console.error("Could not restore expense receipt after failed removal", { expenseId: id, restoreError }),
      );
    }
    if (error instanceof Error && error.message === "EXPENSE_RECEIPT_NOT_EDITABLE") {
      return NextResponse.json({ error: "Receipts can only be changed while an expense is awaiting approval." }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not safely remove the receipt." }, { status: 503 });
  }
}
