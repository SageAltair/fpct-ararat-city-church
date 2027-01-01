import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { getMediaAsset } from "@/modules/media/infrastructure/repository";
import { readMediaFile } from "@/modules/media/infrastructure/storage";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ filename: string }> },
) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "media", ["read_private"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const { filename } = await params;
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp|gif|mp3|wav|ogg|mp4|webm|pdf|docx|txt)$/i.test(filename)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const asset = await getMediaAsset(filename);
  if (!asset || asset.is_public) return NextResponse.json({ error: "Not found." }, { status: 404 });

  try {
    const bytes = await readMediaFile(filename, false);
    const body = new Uint8Array(bytes.byteLength);
    body.set(bytes);
    return new NextResponse(body, {
      headers: {
        "content-type": asset.mime_type || "application/octet-stream",
        "content-length": String(bytes.length),
        "cache-control": "private, no-store",
        "content-disposition": asset.mime_type === "application/pdf" || asset.mime_type === "text/plain"
          ? "inline; filename=\"" + filename + "\""
          : "attachment; filename=\"" + filename + "\"",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "File unavailable." }, { status: 404 });
  }
}
