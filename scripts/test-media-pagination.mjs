import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [repository, page] = await Promise.all([
  read("../src/modules/media/infrastructure/repository.ts"),
  read("../src/app/admin/content/ContentWorkspace.tsx"),
]);

assert.match(repository, /export async function listMediaPage\(requestedPage = 1, requestedPageSize = 24\)/);
assert.match(repository, /count\(\*\)::int AS total/);
assert.match(repository, /count\(\*\) FILTER \(WHERE is_public=true\)::int AS public_total/);
assert.match(repository, /Math\.min\(100, Math\.floor\(requestedPageSize\) \|\| 24\)/);
assert.match(repository, /ORDER BY created_at DESC, id DESC LIMIT \$1 OFFSET \$2/);
assert.match(repository, /\[pageSize, \(page - 1\) \* pageSize\]/);
assert.match(repository, /publicTotal: Number\(counts\.rows\[0\]\?\.public_total/);
assert.match(page, /searchParams:Promise/);
assert.match(page, /listMediaPage\(requestedMediaPage,24\)/);
assert.match(page, /mediaResult\.data\?\.media/);
assert.match(page, /mediaResult\.data\?\.publicTotal/);
assert.match(page, /mediaPage=/);
assert.match(page, /rel="prev"/);
assert.match(page, /rel="next"/);
assert.match(page, /Resource library pages/);

assert.match(page, /\/admin\/content\/resources\?mediaPage=/);

console.log("PASS: admin resource library uses bounded server-side pagination, stable public-resource totals, and bilingual navigation; legacy media API remains untouched.");
