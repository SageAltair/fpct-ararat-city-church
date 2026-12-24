# Public registration and event abuse audit

**Date:** 2026-12-24
**Scope:** local source inspection only
**Branch:** `staging/task-15-public-registration-abuse-audit`
**Baseline commit:** `63435e6` (Task 14, public analytics consent)

## Executive result

**Finding: INCOMPLETE protection.** Public member sign-up has a server-side eligibility guard and Better Auth's own rate limiter. Public event registration and waitlist endpoints have useful transactional integrity checks, but no application-level shared abuse limiter was found on those routes. The public registration eligibility preflight also has no route-level throttle. The source audit was followed by a local-only implementation slice; current implementation evidence is recorded below.

## Route inventory

| Surface | Access | Existing controls | Gap |
|---|---|---|---|
| `POST /api/registration/eligibility` | Anonymous | Email syntax/length validation; registration feature flag; email-provider and public-HTTPS-origin checks; generic response avoids confirming membership | No route-specific shared throttle; no explicit request-body size limit |
| Better Auth `POST /api/auth/sign-up/email` | Public HTTP sign-up, when enabled | Better Auth rate limit (10 requests / 60 seconds); database create hook independently checks email, delivery configuration, public URL and exactly one active, undeleted, unlinked member; forces member role | Shared database storage is selected in production, but migration 0040 is not applied to the normal local DB because historical checksum mismatches 0024 and 0037 remain unresolved. Staging parity is not proven |
| `POST /api/public/events/[id]/registrations` | Anonymous or signed-in | UUID check; input validation; event row lock; published/future/registration-required checks; duplicate check; capacity check; transaction and audit record | No shared per-IP or per-event abuse throttle; distinct fake identities can still consume capacity; no explicit body-size limit |
| `POST /api/public/events/[id]/waitlist` | Anonymous or signed-in | UUID and input validation; event row lock; event capacity check; duplicate check; transaction and audit record; offer token hash and expiry | No shared per-IP/per-event throttle; no explicit body-size limit; successful join can trigger email delivery inline, creating an email-abuse surface |
| Waitlist confirmation via same public waitlist route | Anonymous bearer-token action | Token length validation; token is hashed before lookup; event lock; expiry/status checks | No confirmation-attempt throttle; random token resistance is not a substitute for limiting repeated requests |
| `GET/PATCH /api/events/[id]/registrations` | Authenticated staff with `events.manage_registrations` | Session and permission checks; paginated roster; controlled status transitions | Not an anonymous registration surface; retain authorization and review leader scope separately |

## What is already sound

- The Better Auth create hook is authoritative; bypassing the UI eligibility check does not bypass the active-member eligibility rule.
- The eligibility endpoint does not disclose whether an email belongs to a member.
- Event registration and waitlist joins serialize against the event row, preventing concurrent duplicate/capacity races within the existing transaction model.
- Registration checks duplicates across registrations and active/offered waitlist entries.
- Waitlist confirmation stores a token hash, enforces expiry, and only confirms an active offer.
- Roster access is not public; the staff API requires an authenticated session and explicit permission.
- Public analytics consent is enforced separately on the engagement endpoint; it is not an abuse-control substitute for registration.

## Priority findings

1. **High: event registration and waitlist are unthrottled.** Attackers can submit many distinct names/contact details. Capacity and duplicate checks protect integrity but do not protect availability or staff workload.
2. **High: waitlist join can cause outbound email.** A successful anonymous join can promote an offer and attempt delivery inline. Abuse throttling must run before the database workflow and before any mail side effect.
3. **High: waitlist token confirmation has no attempt limiter.** Preserve the high-entropy token design, and add a shared limiter to constrain repeated invalid attempts by source and event.
4. **Medium: eligibility preflight is unthrottled.** Its generic response is good, but an attacker can still generate database/auth-preflight traffic.
5. **Medium: no explicit request-body size limit is visible in these handlers.** Validate bounded payload size before parsing JSON; keep field-specific validation after parsing.
6. **Release blocker: shared storage readiness is not established.** Better Auth's database-backed limiter depends on migration 0040. Do not apply it or any new migration while local migration checksum drift is unresolved, and do not attempt staging DDL without a fresh recoverable backup and verified restore.

## Recommended implementation sequence

1. Add a small reusable server-side limiter contract and deterministic unit tests, with no database or environment mutation.
2. Add an atomic PostgreSQL-backed bucket implementation and an isolated-schema integration test. Keep keys opaque (for example, HMAC-derived source/event identifiers); do not persist raw IP addresses or emails in limiter keys.
3. Apply layered limits to eligibility, event registration, waitlist join and waitlist confirmation. Use separate buckets for source, event and confirmation attempts; return HTTP 429 with a bounded `Retry-After`.
4. Enforce request-body size limits before JSON parsing. Do not trust arbitrary client-supplied forwarding headers; use only a verified hosting-platform client-IP source and fail safely when it is unavailable.
5. Add abuse tests for parallel requests, independent sources, per-event isolation, expired buckets, malformed bodies, no email side effects on throttled requests, and valid registrations after the limit window.
6. Verify the real deployed staging commit, database parity and backup prerequisites before staging tests. No production changes.

## Explicit non-goals

- No CAPTCHA vendor or third-party tracker selected.
- No new public contact/prayer form exposed.
- No change to membership eligibility or event business rules.
- No changes to staff roster permissions, event leader scope, or notification policy in this audit.
- No staging, Vercel, Supabase, database, storage or production access/mutation.

## Verification

The initial source audit did not itself certify runtime behavior. Follow-up implementation and verification evidence is recorded in the dated section below.


## Implementation evidence - 2026-12-24

- Added migration 0042 for shared PostgreSQL fixed-window counters. HMAC-SHA256 keys are stored instead of raw IP, email, phone or waitlist-token values. Counters cap at limit + 1; the daily analytics-retention cron removes expired rows.
- Production source identity uses only Vercel's edge-generated `x-vercel-forwarded-for` header. Missing/invalid source identity fails closed with 503. Local development uses one shared loopback bucket; caller-controlled forwarding headers are never trusted.
- Eligibility, event registration and waitlist JSON parsing now has streamed byte ceilings (2 KiB for eligibility; 4 KiB for event actions). Oversized requests return 413 before JSON parsing.
- Layered controls: eligibility source 5/minute and email 3/hour; event registration source/event 5/minute and cross-IP contact/event 3/hour; waitlist source/event 5/minute and cross-IP email/event 3/hour; offer confirmation source/event 5/minute and cross-IP token/event 5/hour. Throttles run before event/waitlist service calls and email side effects.
- Isolated local PostgreSQL integration passed with 20 concurrent requests (5 accepted, 15 rejected), independent IP/event buckets, cross-IP contact aggregation, fixed-window reset, Retry-After, fail-closed missing-IP/database errors, and HMAC-only persisted keys. The isolated schema was dropped.
- The automated route contract verifies throttles run before event/waitlist service calls; isolated database tests prove concurrent limit enforcement. A live HTTP route test proving 429 prevents writes/email attempts remains desirable before staging verification. Migration 0042 remains unapplied pending historical migration reconciliation. Staging/production untouched.
