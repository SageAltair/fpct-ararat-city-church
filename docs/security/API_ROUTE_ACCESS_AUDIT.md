# API route access and public-surface audit

**Date:** 2026-12-25  
**Scope:** source-only review of all Next.js API route handlers under `src/app/api`. No endpoint was invoked, no account or data was modified, and no staging/production access was used.

## Inventory

- 104 `route.ts` handlers were discovered.
- 94 contain an obvious session/permission guard or a dedicated verifier/authorization pattern in source.
- 10 do not match the static guard heuristic. Manual review classified all 10; the heuristic is not an authorization test.

## Ten manually reviewed exceptions

| Route | Intended access | Finding |
|---|---|---|
| `auth/[...all]` | Better Auth handler | Delegates to the configured Better Auth instance; not an application-owned unguarded handler. |
| `email/unsubscribe` | Public, opaque token | GET only renders confirmation; POST requires form encoding and RFC 8058 one-click marker, validates a member/email-bound authenticated token, and audits consent revocation. |
| `health` | Public health probe | Returns only app identifier and database connected/degraded status. This is limited infrastructure disclosure; keep response minimal and avoid schema, host, query or credential details. |
| `public/church-settings` | Public read | Explicit allowlist of public church identity/contact/schedule/social/branding fields; no arbitrary settings object is returned. |
| `public/events` | Public read | Reads published events and returns a constrained field projection. |
| `public/media/files/[filename]` | Public read | UUID-plus-extension allowlist, published/public asset lookup, safe content type fallback, `nosniff`, inline disposition and bounded public cache. |
| `public/media` | Public read | Calls public-only media repository query and returns a constrained field projection. |
| `public/sermons` | Public read | Calls published-only sermon query and returns sermon presentation fields. |
| `registration/eligibility` | Public preflight | Bounded JSON, trusted-IP and contact-level rate limits, feature flag, email provider and HTTPS public-origin readiness gates; response avoids disclosing whether an email belongs to a member. |
| `webhooks/resend` | Public provider callback | Fails closed when secret is absent; bounded raw body, Svix signature/timestamp verification, event validation and transactional idempotent persistence. |

The public announcements route is not an exception: it requires a current session and the announcements read permission.

## Public write surfaces

The two unauthenticated event write routes were reviewed separately:
- Event registration: UUID validation, trusted-IP rate limit, 4 KiB body cap, field validation, per-contact hourly limit and repository-level duplicate/capacity/registration-state checks. An authenticated session is optional and is only linked when present.
- Waitlist join/offer confirmation: UUID validation, trusted-IP rate limit, 4 KiB body cap, field validation, per-contact hourly limit, bounded confirmation token, separate confirmation rate limit and repository-level event/offer validation. An authenticated session is optional.

Initial public account registration remains feature-flagged and readiness-gated. Public contact/prayer submission endpoints remain absent.

## Local verification

`pnpm test:public-api-rate-limit` PASS against local PostgreSQL using a temporary isolated schema that was dropped in test cleanup:
- concurrent shared counter: exactly five of twenty requests allowed at the configured threshold;
- independent IP/event buckets and cross-IP contact limit;
- fixed-window reset and Retry-After;
- spoofed/missing production IP metadata fails closed;
- database outage fails closed;
- stored keys are HMAC digests, not raw IP or contact values.

The test deliberately logs the simulated database-outage error while asserting the expected HTTP 503. This is expected test output, not a suite failure.

## Residual checks

- Public health probe exposure is documented; no change made because deployment probes may depend on it.
- Confirm Vercel's trusted client-IP header behavior on staging before relying on production rate-limit behavior. Local tests validate fail-closed handling and counter semantics, not Vercel edge header provenance.
- Exercise public registration/waitlist abuse limits and webhook delivery on staging with synthetic identities only after migration prerequisites are resolved.
- Re-run all route access tests after any route additions or authorization refactors.

## Status

**Source inventory: PASS.** All 104 handlers inventoried; all 10 heuristic exceptions manually classified.  
**Local rate-limit integration test: PASS.**  
**Staging/production: NOT TESTED / UNTOUCHED.**  
**No code changes:** this was a read-only security audit and documentation update.
