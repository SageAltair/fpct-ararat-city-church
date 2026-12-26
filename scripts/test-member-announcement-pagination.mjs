import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [repository, page, api] = await Promise.all([
  read("../src/modules/communication/infrastructure/announcement-targeting.ts"),
  read("../src/app/announcements/page.tsx"),
  read("../src/app/api/announcements/route.ts"),
]);

assert.ok(repository.includes("export async function listMemberAnnouncementsPage"));
assert.ok(repository.includes('SELECT count(*)::int AS total FROM app.announcements a WHERE " + memberAnnouncementWhere'));
assert.ok(repository.includes("LIMIT $2 OFFSET $3"));
assert.ok(repository.includes("member.auth_user_id=$1"));
assert.ok(repository.includes("member.deleted_at IS NULL AND member.membership_status='active'"));
assert.ok(repository.includes("ORDER BY coalesce(a.publish_at,a.created_at) DESC,a.id DESC"));
assert.ok(page.includes("const pageSize=20"));
assert.ok(page.includes("listMemberAnnouncementsPage(session.user.id,pageSize"));
assert.ok(page.includes("Math.min(requestedPage,pageCount)"));
assert.ok(page.includes('aria-label="Kurasa za matangazo"'));
assert.ok(page.includes("Yaliyotangulia") && page.includes("Yanayofuata"));
assert.ok(api.includes("listMemberAnnouncements(s.user.id)"), "Legacy authenticated API list contract must remain unchanged");
console.log("PASS: member announcements use bounded database pagination, full recipient-scoped counts, stable ordering and page clamping; legacy API response remains unchanged.");
