# FPCT data retention and privacy inventory

Date: 2026-12-24
Status: local code/schema inventory; retention policy not approved; no deletion or migration executed.

## Purpose and boundary

This inventory records what the current code and migrations demonstrably retain or clean up. It is not a legal opinion or an approved church retention schedule. Numeric retention periods for member, visitor, pastoral, prayer, attendance, finance, communications and audit records require church leadership approval and appropriate Tanzanian legal/accounting guidance. Do not implement automatic deletion for those categories based on assumptions.

## Automated cleanup currently implemented

| Data | Current behavior | Evidence / caveat |
|---|---|---|
| Anonymous website engagement | Deletes `app.web_engagement_events` older than 180 days. | `src/modules/website/infrastructure/engagement-analytics.ts`; daily `analytics_retention_daily` cron. Table description says hashed random visitor token; no IP, user-agent, query string or form content. |
| Shared public API rate-limit counters | `expires_at` is set to 48 hours after a counter window; daily job deletes expired rows. | `src/lib/security/public-api-rate-limit.ts`, `src/lib/security/public-api-rate-limit-retention.ts`, `src/app/api/cron/analytics-retention/route.ts`. |
| Event waitlist offers | Offer expires after 24 hours and status is changed to `expired`; row and attendee contact data remain. | `src/modules/events/infrastructure/waitlist.ts`. Expiration is workflow state, not data erasure. |
| Auth sessions | Configured session lifetime is 12 hours with a one-hour update age; password reset revokes sessions. | `src/lib/auth/index.ts`. Physical cleanup of expired session rows was not verified in this review. |

## Personal and sensitive records with no identified retention purge

| Category | Stored information / lifecycle | Current gap |
|---|---|---|
| Members | Identity/contact details, membership status, date of birth, emergency contact and restricted notes. `deleted_at` is a soft-delete marker. | No member-record purge or approved retention period found. Soft deletion does not erase the record. |
| Visitors and follow-ups | Name, phone/email, visit date/source, contact consent, assignment, follow-up notes and contact history. `archived_at` changes operational visibility. | No automatic purge found. Consent withdrawal, archive and deletion/retention are separate concepts and need a defined workflow. |
| Prayer requests | Requester identity, request text, confidentiality, assignment and response notes. | Highly sensitive content; no expiry or purge found. Need strict purpose/access rules and a leadership-approved retention schedule. |
| Pastoral cases and notes | Case type, priority, member link, summary and append-only notes with visibility classification. | Highly sensitive pastoral records; no purge found. Need pastoral leadership and legal review before retention automation. |
| Discipleship | Enrollment, mentor, progress, next steps and check-ins. | No retention schedule or automated purge found. |
| Visitor contact history | Append-only follow-up channel, outcome and summary. | No retention schedule; migration comment explicitly says not to put confidential prayer/counselling details here. |
| Audit log | Actor, action, resource, metadata, IP address and user-agent. Described as append-only. | No retention/purge found. Must balance accountability/security evidence against personal-data minimization. Define metadata redaction and retention before any cleanup. |
| Attendance | Attendance records linked to members/visitors and event/session. | No retention schedule or purge found. |
| Giving and expenses | Financial transactions, references, approvals, payment evidence and receipt files. | No purge found. Retention must be set with accounting/legal advice; do not auto-delete. |
| Email campaigns and recipients | Campaign subject/body, recipient email, member link, provider message ID and delivery state. | No recipient-data retention/purge found. Consent withdrawal and delivery suppression must remain auditable. |
| Email provider events | Migration `0045` proposes provider event ID/message ID, event type, timestamp and click host; recipient timestamps are stored on campaign recipients. | Migration is unapplied pending the 0024 checksum gate. No event-retention job exists in the current source. Avoid retaining full URLs or recipient addresses in event logs. |
| In-app notifications | Recipient user, title/body, link, read time and creation time. | No expiry or purge found. |
| Media and documents | Metadata, rights attestation, visibility, storage objects and quarantined files. | Deletion is operator-initiated; cleanup can remain pending. No time-based media purge found. Rights expiry/review is not the same as deleting a file. |
| Announcements and campaign drafts | Content lifecycle statuses and optional announcement `expires_at`. | `expires_at` controls publication lifecycle; it does not delete the underlying record. No draft purge found. |

## Privacy controls already visible in the implementation

- Visitor contact consent has a boolean plus timestamp and recording staff ID. A boolean alone is not a full consent history or withdrawal workflow.
- Member email communication consent and consent timestamp/source are used by campaign policy. Hard-bounce suppression is distinct from consent and should not silently rewrite the original opt-in.
- Pastoral/prayer tables have confidentiality/visibility fields and role-scoped access; notes are append-only.
- Audit records are append-only and include metadata. Sensitive values should not be copied into audit metadata.
- Public engagement analytics use a server-side hash of a random visitor token and avoid direct network identifiers according to the table comment.
- Campaign event tracking is designed to retain provider IDs and click host rather than full links or recipient addresses.

## Decisions required before implementing retention automation

1. **Data owner and purpose:** identify the church role responsible for each category and its lawful/operational purpose.
2. **Retention trigger:** decide whether the clock starts at last activity, conversion, membership end, case closure, event end, consent withdrawal or another explicit event.
3. **Retention period:** obtain leadership and appropriate Tanzanian legal/accounting approval for each category. Do not infer one blanket period.
4. **Archive vs erase:** define when a record becomes inaccessible, when direct identifiers are removed, when records are irreversibly deleted, and when a minimal audit proof must remain.
5. **Consent withdrawal:** define how visitor and email consent withdrawal blocks future contact while preserving a minimal evidence trail.
6. **Access/export/correction:** define how a person requests a copy, correction or erasure and how the church records the decision and exceptions.
7. **Backups and media:** define backup expiry, quarantine expiry, object deletion retries and how erased records age out of recoverable backups.
8. **Legal holds:** define how safeguarding, disputes, financial audits or other lawful holds pause deletion without giving broad access to restricted records.
9. **Operational evidence:** every cleanup job must be idempotent, bounded, dry-run capable, logged with counts only, alert on failure, and tested against a disposable restore before staging.

## Recommended implementation order after policy approval

1. Publish the bilingual privacy notice and consent language with approved controller/contact details, purposes, channels and withdrawal instructions.
2. Add explicit consent withdrawal and correction/export request workflows, with restricted audit events.
3. Implement category-specific retention metadata and a dry-run inventory report first; no deletion in the first release of the job.
4. Review counts and sample IDs under an authorized operator, then add bounded deletion/ anonymization for only the approved low-risk categories.
5. Keep finance, safeguarding/pastoral, prayer and security audit data out of automated purge until category-specific approval and legal holds are implemented.
6. Test cleanup on a disposable database restore, verify object-storage cleanup and backup expiry, then obtain separate staging approval.

## Verification boundary

This review was read-only against local source and migration files. No production or staging database was queried or changed. No retention job was run. Migration `0045` remains unapplied and migration execution remains blocked by unresolved historical migration `0024`.
