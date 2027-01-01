import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { buildContentSecurityPolicy } from "./modules/security/content-security-policy";

function isCspRolloutEnabled(): boolean {
  // CSP rollout is preview-only until the staging report-only phase is reviewed.
  return process.env.VERCEL_ENV === "preview";
}

export function proxy(request: NextRequest) {
  const pathLocale = request.nextUrl.pathname.match(/^\/(sw|en)(?=\/|$)/)?.[1];
  const cookieLocale = request.cookies.get("fpct-locale")?.value;
  const locale = pathLocale ?? (cookieLocale === "en" || cookieLocale === "sw" ? cookieLocale : "sw");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-fpct-locale", locale);

  if (!isCspRolloutEnabled()) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const nonce = randomBytes(18).toString("base64");
  const policy = buildContentSecurityPolicy(nonce);

  // Next.js reads the nonce from the request CSP header and attaches it to
  // framework-generated scripts during rendering.
  requestHeaders.set("Content-Security-Policy", policy);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  // Begin in report-only mode. Do not enforce until staging browser reports
  // have been reviewed and every required origin/style exception is approved.
  response.headers.set("Content-Security-Policy-Report-Only", policy);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/((?!api/|_next/|.*\\..*).*)"],
};
