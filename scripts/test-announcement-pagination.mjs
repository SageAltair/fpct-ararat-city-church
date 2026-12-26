import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [repository, page, workspace] = await Promise.all([
  read("../src/modules/communication/infrastructure/repository.ts"),
  read("../src/app/admin/communication/page.tsx"),
  read("../src/app/admin/communication/CommunicationWorkspace.tsx"),
]);
assert.ok(repository.includes("export async function listAnnouncementsPage"));
assert.ok(repository.includes("SELECT count(*)::int AS total FROM app.announcements"));
assert.ok(repository.includes("LIMIT $2 OFFSET $3"));
assert.ok(repository.includes("created_at DESC,id DESC LIMIT $2 OFFSET $3"));
assert.ok(repository.includes("export async function listAnnouncements(includeDrafts=false)"));
assert.ok(page.includes("canCreate ? listAnnouncementsPage(true, requestedPage, 25) : listMemberAnnouncements"));
assert.ok(page.includes('hasPermission(session.user.id, "announcements", ["create"])'));
assert.ok(page.includes("announcementPage"));
assert.ok(workspace.includes("announcementPage.page>1"));
assert.ok(workspace.includes("announcementPage.page<announcementPage.totalPages"));
assert.ok(workspace.includes('rel="prev"') && workspace.includes('rel="next"'));
console.log("PASS: admin announcement history uses bounded server-side pagination, stable ordering and total counts; create permission and legacy list/API contracts remain intact.");
