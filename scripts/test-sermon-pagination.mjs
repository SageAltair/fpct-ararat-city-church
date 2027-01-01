import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [repository, page, api] = await Promise.all([
  read("../src/modules/sermons/infrastructure/repository.ts"),
  read("../src/app/admin/content/ContentWorkspace.tsx"),
  read("../src/app/api/sermons/route.ts"),
]);

assert.match(repository, /export async function listSermonsPage\(requestedPage = 1, requestedPageSize = 24\)/);
assert.match(repository, /count\(\*\)::int AS total/);
assert.match(repository, /count\(\*\) FILTER \(WHERE status='published'\)::int AS published_total/);
assert.match(repository, /Math\.min\(100, Math\.floor\(requestedPageSize\) \|\| 24\)/);
assert.match(repository, /ORDER BY sermon_date DESC, created_at DESC, id DESC LIMIT \$1 OFFSET \$2/);
assert.match(repository, /\[pageSize, \(page - 1\) \* pageSize\]/);
assert.match(page, /sermonPage\?:string/);
assert.match(page, /listSermonsPage\(requestedSermonPage,24\)/);
assert.match(page, /sermonResult\.data\?\.sermons/);
assert.match(page, /sermonResult\.data\?\.publishedTotal/);
assert.match(page, /sermonPage=/);
assert.match(page, /Publication pages/);
assert.match(page, /rel="prev"/);
assert.match(page, /rel="next"/);
assert.match(api, /listSermons\(\)/);

assert.match(page, /\/admin\/content\/articles\?sermonPage=/);

console.log("PASS: admin publication library uses bounded server-side pagination and full published totals; legacy sermons API remains unchanged.");
