import { NextResponse } from "next/server";
import { databasePool } from "@/lib/auth";
import { readBoundedRawBody } from "@/lib/email/resend-webhook";
import {
  extractEmailUnsubscribeMemberId,
  verifyEmailUnsubscribeToken,
} from "@/lib/email/unsubscribe";

export const runtime = "nodejs";

async function resolveMember(token: string) {
  const memberId = extractEmailUnsubscribeMemberId(token);
  if (!memberId) return null;
  const result = await databasePool.query<{ id: string; email: string | null }>(
    "SELECT id,email FROM app.members WHERE id=$1",
    [memberId],
  );
  const member = result.rows[0];
  if (!member?.email || verifyEmailUnsubscribeToken(token, member.email) !== member.id) return null;
  return member;
}

function page(title: string, message: string, token?: string) {
  const form = token
    ? `<form method="post" action="/api/email/unsubscribe?token=${encodeURIComponent(token)}"><input type="hidden" name="List-Unsubscribe" value="One-Click"><button type="submit">Unsubscribe from church email updates</button></form>`
    : "";
  return new NextResponse(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><main style="font-family:system-ui,sans-serif;max-width:36rem;margin:4rem auto;padding:0 1.25rem;color:#17201b"><h1>${title}</h1><p>${message}</p>${form}</main></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );
}

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const member = await resolveMember(token);
  if (!member) return page("Link unavailable", "This unsubscribe link is invalid or no longer available.");
  return page("Email preferences", "Confirm that you want to stop receiving FPCT Ararat City Church email updates.", token);
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/x-www-form-urlencoded")) {
    return NextResponse.json({ error: "Invalid unsubscribe request." }, { status: 400 });
  }
  const body = await readBoundedRawBody(request, 1024);
  if (!body.ok) return NextResponse.json({ error: "Invalid unsubscribe request." }, { status: body.status });
  if (new URLSearchParams(body.raw).get("List-Unsubscribe") !== "One-Click") {
    return NextResponse.json({ error: "Invalid unsubscribe request." }, { status: 400 });
  }

  const token = new URL(request.url).searchParams.get("token") ?? "";
  const member = await resolveMember(token);
  if (!member) return page("Link unavailable", "This unsubscribe link is invalid or no longer available.");

  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const revoked = await client.query(
      `UPDATE app.members
       SET email_communications_consent = false,
           email_consent_at = NULL,
           email_consent_source = 'one_click_unsubscribe'
       WHERE id = $1 AND email_communications_consent = true
       RETURNING id`,
      [member.id],
    );
    if (revoked.rowCount) {
      await client.query(
        `INSERT INTO app.audit_log(actor_user_id, action, resource, resource_id, metadata)
         VALUES (NULL, 'member.email_consent_revoked_by_unsubscribe', 'member', $1, $2::jsonb)`,
        [member.id, JSON.stringify({ source: "email_one_click_unsubscribe" })],
      );
    }
    await client.query("COMMIT");
    return page("Email preferences updated", "You have been unsubscribed from FPCT Ararat City Church email updates.");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Email unsubscribe could not be persisted", error);
    return NextResponse.json({ error: "Could not update email preferences." }, { status: 500 });
  } finally {
    client.release();
  }
}
