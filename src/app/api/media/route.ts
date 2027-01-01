import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { randomUUID } from "node:crypto";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { matchesFileSignature } from "@/lib/security/file-signature";
import { createMedia, listMedia } from "@/modules/media/infrastructure/repository";
import { deleteMediaObject, saveMediaFile } from "@/modules/media/infrastructure/storage";
import { parseMediaRightsAttestationFromForm } from "@/modules/media/application/media-rights-policy";

export const runtime = "nodejs";

const categories = ["worship", "sermons", "events", "ministries", "people", "outreach", "general"];
const accepted: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/ogg": "ogg",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
};
const maxBytes = 25 * 1024 * 1024;

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "media", ["read"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  const canReadPrivate = await hasPermission(session.user.id, "media", ["read_private"]);
  return NextResponse.json({ media: await listMedia(!canReadPrivate) });
}

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "media", ["upload"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload form." }, { status: 400 });
  }

  const title = String(form.get("title") || "").trim();
  const category = String(form.get("category") || "general");
  const description = String(form.get("description") || "").trim();
  const altText = String(form.get("alt") || "").trim();
  const isPublic = form.get("public") === "on";
  const rightsAttestation = isPublic ? parseMediaRightsAttestationFromForm(form) : null;
  const file = form.get("file");

  if (title.length < 2 || title.length > 180 || !categories.includes(category) || !(file instanceof File)) {
    return NextResponse.json({ error: "Provide a title, category and file." }, { status: 422 });
  }
  if (isPublic && !rightsAttestation) {
    return NextResponse.json({ error: "Complete the rights evidence and confirm public online distribution before publishing." }, { status: 422 });
  }

  const extension = accepted[file.type];
  if (!extension || file.size < 1 || file.size > maxBytes) {
    return NextResponse.json({
      error: "Unsupported file. Use JPG, PNG, WEBP, GIF, MP3, WAV, OGG, MP4, WEBM, PDF, DOCX or TXT up to 25 MB.",
    }, { status: 422 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!matchesFileSignature(file.type, bytes)) {
    return NextResponse.json({ error: "The file contents do not match the selected file type." }, { status: 422 });
  }

  const filename = randomUUID() + "." + extension;

  try {
    await saveMediaFile(filename, bytes, file.type, isPublic);
    const asset = await createMedia({
      title,
      category,
      description,
      altText,
      isPublic,
      rightsAttestation,
      mediaType: file.type.startsWith("image/")
        ? "image"
        : file.type.startsWith("audio/")
          ? "audio"
          : file.type.startsWith("video/")
            ? "video"
            : "document",
      fileUrl: (isPublic ? "/api/public/media/files/" : "/api/media/files/") + filename,
      mimeType: file.type,
      fileSize: file.size,
    }, session.user.id);

    return NextResponse.json({ asset }, { status: 201 });
  } catch {
    await deleteMediaObject(filename, isPublic).catch(() => undefined);
    return NextResponse.json({ error: "Media upload or record creation failed." }, { status: 503 });
  }
}
