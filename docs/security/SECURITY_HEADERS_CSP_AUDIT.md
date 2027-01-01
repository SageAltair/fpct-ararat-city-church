# Security headers and CSP feasibility audit

Date: 2026-12-24
Status: local source inventory; no header policy changed.

## Current response headers

`next.config.ts` applies these headers to every route:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `X-Permitted-Cross-Domain-Policies: none`
- `Strict-Transport-Security: max-age=31536000` only when `VERCEL_ENV=production`

HSTS is intentionally absent in local, development and preview environments. `scripts/test-security-headers.ts` protects this behavior. There is currently no Content-Security-Policy header.

## Source/origin inventory

- No application-authored `<script>` tags, `dangerouslySetInnerHTML`, `eval`, `new Function`, iframe or `srcDoc` usage was found in `src` during this scan.
- External public links navigate to WhatsApp (`wa.me`) and Google Maps. Church-configured website/social URLs are ordinary outbound anchors. They do not need to be added to `connect-src`, `script-src` or `img-src` solely because they are links.
- Resend (`api.resend.com`) is called server-to-server by the email provider module. It is not a browser `connect-src` dependency.
- Public media is served from the church's own `/api/public/media/...` routes; no external image CDN was found in the source scan.
- CSS uses a data-URI SVG background for the decorative grain effect, so a future `img-src` policy must account for `data:` if that effect remains.
- Multiple React `style` attributes are used, including dynamic chart/progress widths and inline layout styles. A strict `style-src` policy will require either a targeted `style-src-attr` exception or refactoring these attributes to classes/CSS variables.
- Next.js hydration emits framework-managed scripts. A production CSP should use a per-request nonce propagated through the Next request/render path; a static `script-src 'self'` policy is not sufficient. No middleware/proxy nonce propagation exists in the current source tree.

## Safe CSP implementation constraints

Do not add a guessed static CSP. Before enabling it:

1. Implement and test per-request nonce generation/propagation using the framework-supported request path.
2. Keep `script-src` nonce-based; do not solve hydration by allowing `unsafe-inline` scripts. Keep `unsafe-eval` out of production.
3. Decide whether dynamic `style` attributes are refactored or whether a narrowly scoped `style-src-attr 'unsafe-inline'` exception is accepted after review.
4. If the decorative grain remains, allow `data:` only in `img-src`; do not broadly allow `data:` scripts.
5. Start with report-only on a staging deployment, capture violations from public, admin, auth, media upload/download, unsubscribe and webhook-adjacent browser flows, then tighten and enforce.
6. Test local development separately; development tooling may need a different policy from production.
7. Preserve the current baseline headers and production-only HSTS behavior.

Potential policy directives to evaluate (not a proposed final header): `default-src 'self'`, nonce-based `script-src`, `style-src 'self'` with the approved inline-style strategy, `img-src 'self' data: blob:`, `font-src 'self' data:`, `connect-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`. Add any other origin only when a captured browser violation and a verified application dependency justify it.

## Verification

- Existing `pnpm test:security-headers` asserts the baseline headers in local/preview/development, production-only HSTS and deliberate absence of an unreviewed CSP.
- Source scan found no app-authored script/iframe/HTML injection sink. Inline styles and Next.js hydration are the concrete blockers to a strict CSP today.
- No staging or production deployment, header change or database action was performed.

## CSP nonce rollout implementation - 2026-12-26

- Added `src/proxy.ts` using the Next.js 16 proxy request pipeline. On Vercel Preview only, it creates a fresh 18-byte cryptographic nonce per page request, forwards a nonce-bearing `Content-Security-Policy` request header for Next.js script nonce extraction, and returns the matching policy as `Content-Security-Policy-Report-Only`. API routes, Next static/image internals and dotted static-file paths are excluded.
- Added a focused policy builder: `default-src 'self'`; nonce-based `script-src` and `style-src`; narrowly scoped `style-src-attr 'unsafe-inline'` for existing React dynamic style attributes; local/data/blob image handling; same-origin connections; and object/base/form/frame restrictions. No `unsafe-eval`, no inline script allowance, and no third-party browser origins were added.
- Root layout is explicitly dynamic because per-request nonces cannot be applied to statically prerendered HTML. This moves app pages to request-time rendering and adds `private, no-store` to preview HTML responses. Measure preview latency before deciding whether to retain this trade-off.
- CSP is deliberately **preview-only and report-only**. Production receives no CSP from this proxy until preview browser violations are reviewed and the policy is approved. No reporting collector is configured; violations are currently observable in browser developer tools during QA. Do not treat this as an enforced policy.
- Verification: `pnpm run test:security-csp`, `pnpm run test:security-headers`, TypeScript, targeted ESLint, `git diff --check`, and optimized Next.js 16.5.2 build PASS. Local preview-mode HTTP smoke: homepage and login returned HTTP 200 with report-only CSP and matching per-request nonces on generated scripts. The admin request also carried the nonce, but returned HTTP 500 because the existing local database is missing Better Auth `rateLimit` (migration 0040 is unapplied); this is an unrelated pre-existing local migration blocker, not an admin CSP pass.
- No database migration, staging, production, deployment, commit or push. P1.4 remains IN PROGRESS pending preview browser violation review, reporting/monitoring decision, approved inline-style strategy, staff MFA, legal/privacy/retention policy and staging authorization verification.

### CSP local multi-route follow-up - 2026-12-26

- Repeated the preview-mode production-server smoke after the initial nonce check. Homepage, login, Swahili Visit/Contact and English Visit/Contact each returned HTTP 200 with a report-only policy, a matching nonce on every generated script tag, and `Cache-Control: private, no-store`.
- All six responses had distinct nonces; no generated script was missing its request nonce. No inline style elements were emitted on these routes, so the temporary `style-src-attr` exception remains only for React style attributes, not `<style>` blocks.
- The admin route remains excluded from PASS because the local database still lacks Better Auth `rateLimit`; it returned HTTP 500 while CSP propagation itself was present. Do not resolve by bypassing migration 0040 / migration-history safeguards.
- Local server stopped. No deployment, staging, production, database, commit or push actions.


## Staging authentication hardening follow-up - 2027-01-01

- Added an explicit CSP mode resolver. The policy remains report-only by default on Vercel Preview; enforcement is available only when `FPCT_CSP_MODE=enforce` is configured on the exact `staging/task-18-email-campaign-audit` branch. Production and local development remain outside this rollout. Nonce propagation and the narrowly scoped React style-attribute exception are retained.
- The staging browser-violation review is still not complete. The preview is protected by Vercel SSO, and no authenticated browser evidence covering public, admin, authentication, media and account flows was available during this pass. Do not set `FPCT_CSP_MODE=enforce` until that review is completed. The mode gate is implemented and covered by tests, but enforcement is not yet active.
- Authentication now sets Secure cookies on Vercel Preview as well as Production, keeps local HTTP development usable, rejects weak/placeholder Better Auth secrets, and fails startup if server-only secret names are configured with a `NEXT_PUBLIC_` prefix.
- The server-only secret guard allows public Supabase URL/anon-key configuration while rejecting public database URLs, migration URLs, passwords, tokens, service keys and private API keys.
- No `unsafe-eval` or inline-script exception was introduced. The existing `style-src-attr 'unsafe-inline'` exception remains and still requires a documented acceptance or a later CSS refactor.

- A live preview access probe was redirected to the Vercel Authentication page before the application loaded. CSP messages observed during that probe belonged to Vercel's own login page (its restrictive `script-src 'none'` / `connect-src 'none'` policy), not the FPCT application. They are excluded from the application's CSP findings. The short-lived preview share link was not used to access the app; Vercel Authentication was not disabled.
