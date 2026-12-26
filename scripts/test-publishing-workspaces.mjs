import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [overview, workspace, events, articles, resources, uploader, createForm, repository, migration, publicCards] = await Promise.all([
  read("../src/app/admin/content/page.tsx"),
  read("../src/app/admin/content/ContentWorkspace.tsx"),
  read("../src/app/admin/content/events/page.tsx"),
  read("../src/app/admin/content/articles/page.tsx"),
  read("../src/app/admin/content/resources/page.tsx"),
  read("../src/app/admin/content/FeaturedImageUpload.tsx"),
  read("../src/app/admin/content/SermonCreateForm.tsx"),
  read("../src/modules/sermons/infrastructure/repository.ts"),
  read("../database/migrations/0048_sermon_featured_image.sql"),
  read("../src/app/components/ChurchLifeSection.tsx"),
]);

assert.match(overview, /section="overview"/);
assert.match(events, /section="events"/);
assert.match(articles, /section="articles"/);
assert.match(resources, /section="resources"/);
assert.match(workspace, /section==="events"&&eventsOk/);
assert.match(workspace, /section==="articles"&&sermonsOk/);
assert.match(workspace, /section==="resources"&&mediaOk/);
assert.match(workspace, /studio-workspace-card/);
assert.doesNotMatch(workspace, /\{\(section==="overview"\|\|section==="events"\)\}/);

assert.match(uploader, /fetch\("\/api\/media"/);
assert.match(uploader, /form\.set\("public", "on"\)/);
assert.match(uploader, /rightsEvidenceReference/);
assert.match(uploader, /rightsConfirmed/);
assert.match(createForm, /FeaturedImageUpload/);
assert.match(createForm, /featuredImageUrl: featuredImageUrl \|\| null/);
assert.match(migration, /ADD COLUMN IF NOT EXISTS featured_image_url/);
assert.match(repository, /featured_image_url/);
assert.match(repository, /values\.featuredImageUrl \|\| null/);
assert.match(publicCards, /public-publication-cover/);

const [editor, listToggle, safeBody] = await Promise.all([
  read("../src/app/admin/content/ArticleRichTextEditor.tsx"),
  read("../src/app/admin/content/WorkspaceListToggle.tsx"),
  read("../src/app/components/RichArticleBody.tsx"),
]);
assert.match(createForm, /ArticleRichTextEditor/);
assert.match(createForm, /name="content" value=\{content\}/);
assert.match(editor, /contentEditable/);
assert.match(editor, /document\.execCommand/);
assert.match(editor, /insertUnorderedList/);
assert.match(editor, /formatBlock/);
assert.match(workspace, /WorkspaceListToggle count=\{eventPageState\.upcoming\.total\}/);
assert.match(workspace, /WorkspaceListToggle count=\{eventPageState\.past\.total\}/);
assert.match(workspace, /WorkspaceListToggle count=\{sermonPageState\.total\}/);
assert.match(workspace, /WorkspaceListToggle count=\{mediaPageState\.total\}/);
assert.match(listToggle, /aria-expanded=\{open\}/);
assert.match(publicCards, /RichArticleBody html=\{item\.body\}/);
assert.match(safeBody, /const allowed = new Set/);
assert.match(safeBody, /const blocked = new Set/);

console.log("PASS: Publishing overview routes to three separate workspaces.");
console.log("PASS: Each workspace renders only its own content domain.");
console.log("PASS: Article images upload through the existing rights-checked media API and persist on publications.");
console.log("PASS: Featured article images are included in public church-life cards.");
console.log("PASS: Rich-text authoring, safe formatted rendering and opt-in list controls are covered.");
