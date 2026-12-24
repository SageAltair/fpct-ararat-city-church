import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");

const audit = read("src/modules/members/infrastructure/audit.ts");
assert.match(audit, /resource,resource_id,metadata\) VALUES\(\$1,\$2,'member',\$3,\$4::jsonb\)/, "member audit helper must use the canonical member resource");
assert.match(audit, /client: PoolClient \| null/, "member audit helper must support transaction-bound and standalone writes");

const repository = read("src/modules/members/infrastructure/repository.ts");
assert.match(repository, /recordMemberAudit/, "member repository must use the shared audit helper");
assert.doesNotMatch(repository, /async function auditMember\(/, "member repository must not maintain a duplicate audit implementation");
assert.match(repository, /member\.bulk_imported/, "bulk member imports must have an aggregate audit event");

const memberAuditSources = [
  ["src/app/api/members/[id]/route.ts", "member.profile_viewed"],
  ["src/app/api/members/[id]/role/route.ts", "member.portal_role_changed"],
  ["src/app/api/members/[id]/link-account/route.ts", "member.account_linked"],
  ["src/app/api/members/[id]/invite/route.ts", "member.portal_invitation_prepared"],
  ["src/app/api/members/[id]/invite/route.ts", "member.portal_invitation_sent"],
  ["src/app/api/members/[id]/invite/route.ts", "member.portal_invitation_failed"],
  ["src/app/api/members/[id]/invite/route.ts", "member.portal_invitation_orphaned"],
  ["src/app/api/members/me/route.ts", "member.self_profile_updated"],
  ["src/app/api/members/me/claim/route.ts", "member.self_account_linked"],
  ["src/app/api/members/me/password/route.ts", "member.password_changed"],
  ["src/app/api/members/me/sessions/route.ts", "member.session_revoked"],
  ["src/app/api/members/export/route.ts", "member.directory_exported"],
  ["src/app/admin/members/page.tsx", "member.directory_viewed"],
  ["src/app/admin/members/[id]/page.tsx", "member.profile_viewed"],
  ["src/app/api/visitors/[id]/convert/route.ts", "member.created_from_visitor"],
];
for (const [path, action] of memberAuditSources) {
  const source = read(path);
  assert.match(source, /recordMemberAudit/, `${path} must use the shared member audit helper`);
  const unawaitedCalls = source.split(/\r?\n/).filter((line) => line.includes("recordMemberAudit(") && !line.includes("await recordMemberAudit("));
  assert.equal(unawaitedCalls.length, 0, `${path} must await every member audit write`);
  assert.ok(source.includes(action), `${path} must preserve ${action}`);
}

const mediaRepository = read("src/modules/media/infrastructure/repository.ts");
assert.match(mediaRepository, /recordMediaAudit/, "media events must use the media audit helper");
assert.match(mediaRepository, /VALUES\(\$1,\$2,'media',\$3,\$4::jsonb\)/, "media audit events must use resource=media");
assert.match(mediaRepository, /pg_advisory_xact_lock/, "media mutations must use a transaction-scoped per-asset lock");
assert.match(mediaRepository, /operation: \(client: PoolClient\) => Promise<T>/, "media mutation lock must reuse its transaction client");

const deletion = read("src/modules/media/application/delete-media-file.ts");
assert.match(deletion, /withMediaMutationLock/, "media deletion must serialize with visibility changes");
assert.ok(deletion.indexOf("await withMediaMutationLock") < deletion.indexOf("await deleteQuarantinedMedia"), "permanent quarantine cleanup must happen only after the database transaction commits");
const visibility = read("src/modules/media/application/update-media-visibility.ts");
assert.match(visibility, /withMediaMutationLock/, "media visibility changes must serialize with deletion");
assert.match(visibility, /movement\.value/, "visibility changes must compensate storage if the database commit fails");

const mediaAuditPage = read("src/app/admin/audit/page.tsx");
for (const action of ["media.created", "media.deleted", "media.visibility_updated"]) {
  assert.ok(mediaAuditPage.includes(action), `audit history must label ${action}`);
}
assert.match(mediaAuditPage, /'member','media','user_account','auth_session'/, "legacy account and session events must remain visible in admin audit history");

console.log("PASS: canonical member audit coverage, media audit resource, commit-safe deletion, transaction-scoped locking, and audit history visibility.");
