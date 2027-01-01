import { NextResponse } from "next/server";
import { getMediaAsset } from "@/modules/media/infrastructure/repository";
import { readMediaFile } from "@/modules/media/infrastructure/storage";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ filename: string }> },
) {
  const { filename } = await params;
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp|gif|mp3|wav|ogg|mp4|webm|pdf|docx|txt)$/i.test(filename)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const asset = await getMediaAsset(filename, true);
  if (!asset || !asset.is_public) return NextResponse.json({ error: "Not found." }, { status: 404 });

  try {
    const bytes = await readMediaFile(filename, true);
    const body = new Uint8Array(bytes.byteLength);
    body.set(bytes);
    return new NextResponse(body, {
      headers: {
        "content-type": asset.mime_type || "application/octet-stream",
        "content-length": String(bytes.length),
        "cache-control": "public, max-age=3600",
        "content-disposition": "inline",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "File unavailable." }, { status: 404 });
  }
}
