import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { updateSermon } from "@/modules/sermons/infrastructure/repository";

export const runtime = "nodejs";

function validFeaturedImage(value: unknown) {
  return value === undefined || value === null || value === "" ||
    (typeof value === "string" && value.startsWith("/api/public/media/files/") && !value.includes(".."));
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "sermons", ["update"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }

  if (
    typeof body.title !== "string" || body.title.trim().length < 2 ||
    typeof body.sermonDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.sermonDate) ||
    !["sw", "en"].includes(String(body.language)) ||
    !["sermon", "teaching", "article", "devotional"].includes(String(body.contentType || "sermon")) ||
    !["draft", "published", "archived"].includes(String(body.status)) ||
    !validFeaturedImage(body.featuredImageUrl) ||
    [body.audioUrl, body.videoUrl].some(value =>
      value !== undefined && value !== null && value !== "" &&
      (typeof value !== "string" || !/^https:\/\//i.test(value))
    )
  ) {
    return NextResponse.json({ error: "Invalid publication details." }, { status: 422 });
  }

  try {
    const sermon = await updateSermon(id, body, session.user.id);
    return sermon
      ? NextResponse.json({ sermon })
      : NextResponse.json({ error: "Publication not found." }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "Publication update failed." }, { status: 503 });
  }
}
