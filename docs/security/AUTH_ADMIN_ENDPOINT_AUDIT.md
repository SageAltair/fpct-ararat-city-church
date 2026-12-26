# Better Auth administrative endpoint audit

Date: 2026-12-24
Status: local hardening implemented; no staging or production changes.

## Scope

Reviewed `src/lib/auth/index.ts`, `src/lib/auth/permissions.ts`, the Better Auth admin plugin shipped in the installed `better-auth` package, all application references to admin API methods, member invitation and role-management routes, and member self-service session management.

## Finding

The Better Auth admin plugin exposes generic user/session administration endpoints. Before this change, `super_admin` inherited nearly all generic user actions: list, ban, impersonate, impersonate-admins, delete, set-password, set-email, set-phone, get and update. It also inherited admin session list/revoke/delete. The app did not call those generic admin methods except `auth.api.createUser` for invitation provisioning.

This was unnecessary attack surface. In particular, generic impersonation and direct password-setting can bypass the church's explicit member invitation, consent, audit and account-lifecycle workflows. Generic user deletion can orphan the church member record and its audit trail.

## Implemented least-privilege change

- `super_admin` now has only `user.create` on the Better Auth admin plugin and an empty `session` permission set.
- `church_admin` retains only `user.create`, because the authorized invitation endpoint provisions member accounts. It does not receive generic list, ban, impersonation, delete, password/email/phone setting, get/update or session administration.
- `set-role` remains disabled for all Better Auth admin plugin calls. Role changes continue through `POST /api/members/[id]/role`, which validates the role, prevents self-role changes and last-super-admin demotion, serializes the operation and records a member audit entry.
- Invitation provisioning continues through `POST /api/members/[id]/invite`, which validates the active member and email, locks the member/email records, creates only a default-role member account, links it transactionally and records preparation/sent/failure/orphan audit events. Password setup is delivered through the configured reset-password email flow; no generic admin set-password API is needed.
- Member self-service session listing/revocation remains available through `/api/members/me/sessions`, guarded by `members.read_own`. This uses the standard current-user session API, not the disabled admin plugin's cross-user session-management permissions.
- No impersonation, generic account deletion, direct password setting, generic account update or cross-user session-management method is referenced by application source.

## Verification

- `pnpm test:authorization`: PASS, 299 assertions across eight church roles. Regression assertions now reject every unused Better Auth admin action for both super_admin and church_admin, while preserving `user.create` for invitation provisioning.
- `pnpm typecheck`: PASS.
- Targeted ESLint for `src/lib/auth/permissions.ts` and `scripts/test-role-permissions.ts`: PASS.
- `git diff --check`: PASS.

## Not done / boundaries

- No Better Auth database migration or user/session record was changed.
- No staging or production endpoint was invoked.
- No user account, role or password was changed.
- This does not replace a later staging authorization smoke test with synthetic accounts.
