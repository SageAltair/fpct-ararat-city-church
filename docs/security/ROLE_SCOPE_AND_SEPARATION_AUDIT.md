# Role scope and separation-of-duties audit

Date: 2026-12-24
Branch: `staging/task-16-role-scope-audit`
Scope: source review, local code changes and isolated PostgreSQL tests only. No staging or production access.

## Executive result

**PARTIAL PASS / RELEASE GATE INCOMPLETE.** Three role-scope problems were confirmed and contained in local code. Expense maker-checker-payer separation was already enforced by application logic and is now additionally protected by a forward-only database migration. Operational staffing and staging role behavior remain unverified.

## Findings and changes

### 1. Ministry leader access to church-wide events and attendance

**Finding:** `church_events` has no `ministry_id` relationship. The event repository lists and updates church-wide events without a ministry scope. The `ministry_leader` role previously had `events.create`, `events.update`, `events.manage_registrations`, `events.export`, and generic attendance `read/record/update`. Generic attendance routes could list sessions, read registers, record check-ins and close sessions without checking the leader's ministry assignment. That was broader than the intended ministry boundary and exposed attendee roster data.

**Containment implemented:**
- Ministry leaders retain read-only access to church-wide events. Create, update, registration management and roster export permissions are removed until event records can be linked to a ministry.
- Generic attendance permissions are removed from the ministry-leader role.
- A leader can still create an attendance register from an activity in a ministry where they are an active leader/assistant leader.
- Viewing, recording and closing an attendance register now requires that the register belongs to a non-cancelled activity in an active ministry where the user's linked active member record has an active leader/assistant-leader assignment.
- The global attendance list, generic session creation, CSV import and exports remain unavailable to ministry leaders. Their attendance workflow is reached from their scoped ministry activity.

**Remaining:** Add a reviewed `ministry_id` relationship to church events, update event create/edit UI and repository queries, and add scoped registration roster/export checks before restoring ministry-leader event write permissions. Confirm the activity attendance path in a staging browser test.

### 2. Confidential pastoral cases

**Finding:** `church_admin` previously had full `pastoral_care` read/create/update/assign/close permissions and was included in the care-staff lookup. The case repository returns pastoral-visibility notes to any actor allowed to read cases, so the broad role permission exposed confidential case data beyond pastors.

**Containment implemented:** Only `pastor` and `super_admin` retain `pastoral_care` permissions and appear as assignable pastoral case staff. `church_admin` no longer has pastoral-case access. `prayer_requests` permissions are a separate workflow and were not changed in this task; their confidentiality policy needs its own review.

### 3. Expense three-person rule

**Existing application controls:** `decideExpense` rejects the submitter as approver. `markExpensePaid` requires both `submitted_by <> payer` and `approved_by <> payer`. Migration 0009 already constrains `approved_by <> submitted_by`.

**Hardening added:** Migration `0043_expense_three_person_separation.sql` adds database checks that the payer differs from both submitter and approver. A preflight refuses to add the constraints if existing rows violate the rule. It does not rewrite or delete historical records.

**Operational question remains:** The workflow requires three distinct people. The source role model shows finance officers and super-admins can approve/pay, while church admins can submit but cannot approve/pay. Actual active account counts and an approved backup/delegation arrangement have not been checked. Do not weaken the rule without treasurer/church leadership approval.

## Verification

- `pnpm run test:authorization`: PASS, including role permissions, pastoral access, ministry leader event/attendance denial, scoped attendance route contracts and finance actor separation.
- `pnpm run test:expense-separation`: PASS on isolated local PostgreSQL schemas. A valid three-person row succeeds; payer=submitter and payer=approver are rejected; migration preflight refuses conflicting historical rows. Both schemas were dropped.
- TypeScript, targeted ESLint, Next.js production build and `git diff --check`: PASS after the complete Task 16 changes.

## Explicit non-actions and blockers

- Migration 0043 has not been applied to the normal local database. It is a forward-only migration pending historical checksum reconciliation for 0024 and 0037.
- No member, ministry, pastoral case, expense or finance data was read or modified for this audit. The isolated test schemas contained synthetic rows only and were removed.
- No staging, Vercel, storage or production resource was accessed or changed.
- **INCOMPLETE:** live staging tests for ministry leader own-ministry attendance and pastoral-case denial; church-wide event-to-ministry data model; three-person operational staffing confirmation.
