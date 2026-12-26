# Prayer-request confidentiality and self-access audit

**Date:** 2026-12-25  
**Scope:** local source review and local role/route regression checks. No real prayer-request records were queried or changed; no staging or production access.

## Access model confirmed

| Role | Create | Read | Scope | Update |
|---|---:|---:|---|---:|
| super_admin | Yes | Yes | All requests | Yes |
| pastor | Yes | Yes | All requests | Yes |
| church_admin | Yes | Yes | Leadership-confidential requests only | Yes, leadership scope only |
| secretary | Yes | Yes | Own submissions only | No |
| ministry_leader | Yes | Yes | Own submissions only | No |
| member | Yes | Yes | Own submissions only | No |
| finance_officer | No | No | None | No |
| media_editor | No | No | None | No |

The role list reflects current application permissions, not a leadership-approved policy statement. Confirm it with church leadership before release.

## Findings and changes

1. **Self-service gap:** secretary and ministry-leader roles could submit prayer requests but had no `read_own` permission and could not use the care workspace to see their own submissions. Added `read_own` without granting access to all requests. The admin care page now loads only their own submissions and explicitly excludes the ordinary member role from the admin workspace.
2. **Data minimization:** the own-request repository query filters by `submitted_by` and suppresses internal response notes and assignment identity. Broad staff reads remain restricted by role; church admins receive only `leadership` confidentiality records, while pastors/super-admins retain the authorized pastoral view.
3. **Sensitive response caching:** prayer GET/PATCH responses now explicitly use private/no-store cache controls.
4. **Request-size safety:** create and update routes now use bounded JSON parsing (8 KiB) and reject non-object JSON before field access. Existing field-level length limits remain in place.
5. **Audit trail:** request reads continue to record access scope and record count. Create/update operations retain their audit events.

## Verification

- `pnpm test:authorization` PASS: 315 role, route, repository-scope and member-patch assertions across eight roles.
- `pnpm typecheck` PASS; `pnpm build` PASS (Next.js 16.5.2, 104 routes).
- Targeted ESLint on changed permissions, care page, prayer routes and authorization test PASS.
- `git diff --check` PASS.

## Remaining considerations

- The member-facing portal should continue to use its own member-scoped experience; ordinary members are not routed into the admin care workspace.
- Church leadership should explicitly approve which roles may create leadership-confidential requests and which roles may view them. Current implementation permits any role with create permission to choose either confidentiality level, but that choice does not expand the submitter's read scope.
- No database migration is required for these permission and request-validation changes.
- Staging browser and role verification remain outstanding.

**Result:** local least-privilege and request-hardening changes PASS. Staging verification NOT RUN.
