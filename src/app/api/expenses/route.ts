import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { matchesFileSignature } from "@/lib/security/file-signature";
import { createExpense, listExpenseCategories, listExpenses } from "@/modules/finance/infrastructure/repository";
import { deleteMediaObject, saveMediaFile } from "@/modules/media/infrastructure/storage";

export const runtime = "nodejs";
const receiptTypes: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const maxReceiptBytes = 10 * 1024 * 1024;
const validDateOnly = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "expenses", ["read"]))) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  const [records, categories] = await Promise.all([listExpenses(), listExpenseCategories()]);
  return NextResponse.json({ records, categories });
}

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "expenses", ["create"]))) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  let body: Record<string, unknown>;
  let receipt: File | null = null;
  try {
    if ((req.headers.get("content-type") || "").includes("multipart/form-data")) {
      const form = await req.formData();
      body = Object.fromEntries(["categoryId", "title", "vendorName", "amount", "incurredOn", "receiptReference"].map((key) => [key, form.get(key)]));
      const candidate = form.get("receipt");
      receipt = candidate instanceof File && candidate.size > 0 ? candidate : null;
    } else {
      const parsed: unknown = await req.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json({ error: "A JSON object is required." }, { status: 400 });
      }
      body = parsed as Record<string, unknown>;
    }
  } catch {
    return NextResponse.json({ error: "Invalid expense submission." }, { status: 400 });
  }

  const amount = Number(body.amount);
  if (typeof body.categoryId !== "string" || typeof body.title !== "string" || body.title.trim().length < 3 || body.title.length > 180
    || !/^\d+(\.\d{1,2})?$/.test(String(body.amount)) || !Number.isFinite(amount) || amount <= 0 || amount > 999999999999
    || typeof body.incurredOn !== "string" || !validDateOnly(body.incurredOn)
    || body.vendorName != null && (typeof body.vendorName !== "string" || body.vendorName.length > 160)
    || body.receiptReference != null && (typeof body.receiptReference !== "string" || body.receiptReference.length > 120)) {
    return NextResponse.json({ error: "Check the expense details and amount." }, { status: 422 });
  }

  let filename: string | null = null;
  try {
    if (receipt) {
      const extension = receiptTypes[receipt.type];
      if (!extension || receipt.size > maxReceiptBytes) return NextResponse.json({ error: "Receipt must be a PDF, JPG, PNG or WEBP file up to 10 MB." }, { status: 422 });
      const bytes = Buffer.from(await receipt.arrayBuffer());
      if (!matchesFileSignature(receipt.type, bytes)) return NextResponse.json({ error: "Receipt contents do not match the selected file type." }, { status: 422 });
      filename = "expense-" + randomUUID() + "." + extension;
      await saveMediaFile(filename, bytes, receipt.type, false);
    }
    const expense = await createExpense({ ...body, receiptUrl: filename }, session.user.id);
    return NextResponse.json({ expense }, { status: 201 });
  } catch (error) {
    if (filename) await deleteMediaObject(filename, false).catch(() => undefined);
    if ((error as { code?: string }).code === "EXPENSE_CATEGORY_NOT_ACTIVE") return NextResponse.json({ error: "The selected expense category is no longer active." }, { status: 422 });
    return NextResponse.json({ error: "Could not submit expense or securely store its receipt." }, { status: 422 });
  }
}
