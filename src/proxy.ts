import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { buildContentSecurityPolicy } from "./modules/security/content-security-policy";
import { resolveCspMode } from "./modules/security/csp-rollout";

export function proxy(request: NextRequest) {
  const pathLocale = request.nextUrl.pathname.match(/^\/(sw|en)(?=\/|$)/)?.[1];
  const cookieLocale = request.cookies.get("fpct-locale")?.value;
  const locale = pathLocale ?? (cookieLocale === "en" || cookieLocale === "sw" ? cookieLocale : "sw");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-fpct-locale", locale);

  const cspMode = resolveCspMode({
    vercelEnv: process.env.VERCEL_ENV,
    gitBranch: process.env.VERCEL_GIT_COMMIT_REF,
    configuredMode: process.env.FPCT_CSP_MODE,
  });
  if (cspMode === "off") {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const nonce = randomBytes(18).toString("base64");
  const policy = buildContentSecurityPolicy(nonce);

  // Next.js extracts this nonce and attaches it to framework-generated scripts.
  requestHeaders.set("Content-Security-Policy", policy);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  if (cspMode === "enforce") {
    response.headers.set("Content-Security-Policy", policy);
  } else {
    response.headers.set("Content-Security-Policy-Report-Only", policy);
  }
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/((?!api/|_next/|.*\\..*).*)"],
};
