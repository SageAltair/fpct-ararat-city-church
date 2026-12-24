import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import {
  MediaVisibilityNotFoundError, MediaVisibilityInUseError,
  changeMediaVisibility,
} from "@/modules/media/application/update-media-visibility";
import { deleteMediaFile, MediaNotFoundError, MediaInUseError } from "@/modules/media/application/delete-media-file";
import { parseMediaRightsAttestation } from "@/modules/media/application/media-rights-policy";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Context) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "media", ["update"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  if (typeof body.isPublic !== "boolean") {
    return NextResponse.json({ error: "Visibility must be public or private." }, { status: 422 });
  }
  const rightsAttestation = body.isPublic ? parseMediaRightsAttestation(body.rights) : null;
  if (body.isPublic && !rightsAttestation) {
    return NextResponse.json({ error: "Complete the rights evidence and confirm public online distribution before publishing." }, { status: 422 });
  }

  try {
    const asset = await changeMediaVisibility(id, body.isPublic, session.user.id, rightsAttestation ?? undefined);
    return NextResponse.json({ asset });
  } catch (error) {
    if (error instanceof MediaVisibilityInUseError) return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof MediaVisibilityNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    console.error("Media visibility update failed", error);
    return NextResponse.json({ error: "Visibility update failed. The original file was preserved where possible." }, { status: 503 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "media", ["delete"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });

  try {
    const result = await deleteMediaFile(id, session.user.id);
    return NextResponse.json(result, { status: result.fileCleanupPending ? 202 : 200 });
  } catch (error) {
    if (error instanceof MediaInUseError) return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof MediaNotFoundError) return NextResponse.json({ error: error.message }, { status: 404 });
    console.error("Media deletion failed", error);
    return NextResponse.json({ error: "Media deletion failed. The original resource was preserved where possible." }, { status: 503 });
  }
}
