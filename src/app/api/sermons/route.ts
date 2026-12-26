import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { createSermon, listSermons } from "@/modules/sermons/infrastructure/repository";

export const runtime = "nodejs";
const languages = ["sw", "en"];
const types = ["sermon", "teaching", "article", "devotional"];

function validFeaturedImage(value: unknown) {
  return value === undefined || value === null || value === "" ||
    (typeof value === "string" && value.startsWith("/api/public/media/files/") && !value.includes(".."));
}

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "sermons", ["read"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  return NextResponse.json({ sermons: await listSermons() });
}

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!(await hasPermission(session.user.id, "sermons", ["create"]))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }

  if (
    typeof body.title !== "string" || body.title.trim().length < 2 ||
    typeof body.sermonDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.sermonDate) ||
    !languages.includes(String(body.language)) ||
    !types.includes(String(body.contentType || "sermon")) ||
    !["draft", "published"].includes(String(body.status)) ||
    !validFeaturedImage(body.featuredImageUrl) ||
    [body.audioUrl, body.videoUrl].some(value =>
      value !== undefined && value !== null && value !== "" &&
      (typeof value !== "string" || !/^https:\/\//i.test(value))
    )
  ) {
    return NextResponse.json({ error: "Provide valid publication details." }, { status: 422 });
  }

  try {
    return NextResponse.json({ sermon: await createSermon(body, session.user.id) }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Publication could not be saved." }, { status: 503 });
  }
}
