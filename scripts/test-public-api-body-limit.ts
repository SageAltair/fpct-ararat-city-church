import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { readBoundedJson } from "../src/lib/security/read-bounded-json";

async function main() {
  const valid = await readBoundedJson(new NextRequest("http://localhost/api", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "member@example.org" }),
  }), 128);
  assert.equal(valid.ok, true);
  if (valid.ok) assert.deepEqual(valid.value, { email: "member@example.org" });

  const tooLargeByHeader = await readBoundedJson(new NextRequest("http://localhost/api", {
    method: "POST", headers: { "content-type": "application/json", "content-length": "1000" }, body: "{}",
  }), 32);
  assert.deepEqual(tooLargeByHeader, { ok: false, status: 413 });

  const tooLargeByStream = await readBoundedJson(new NextRequest("http://localhost/api", {
    method: "POST", headers: { "content-type": "application/json", "content-length": "1" }, body: "x".repeat(256),
  }), 32);
  assert.deepEqual(tooLargeByStream, { ok: false, status: 413 });

  const malformed = await readBoundedJson(new NextRequest("http://localhost/api", {
    method: "POST", headers: { "content-type": "application/json" }, body: "{not-json}",
  }), 128);
  assert.deepEqual(malformed, { ok: false, status: 400 });

  const missing = await readBoundedJson(new NextRequest("http://localhost/api", { method: "POST" }), 128);
  assert.deepEqual(missing, { ok: false, status: 400 });

  const pastoralCaseRoute = readFileSync("src/app/api/care/cases/route.ts", "utf8");
  assert.match(pastoralCaseRoute, /readBoundedJson\(r,\s*8192\)/);
  assert.match(pastoralCaseRoute, /parsed\.status===413\s*\?\s*"Request body is too large\."\s*:\s*"Invalid JSON\."/);
  assert.match(pastoralCaseRoute, /!parsed\.value\s*\|\|\s*typeof parsed\.value!=="object"\s*\|\|\s*Array\.isArray\(parsed\.value\)/);
  assert.doesNotMatch(pastoralCaseRoute, /await r\.json\(\)/);

  const discipleshipRoute = readFileSync("src/app/api/care/discipleship/route.ts", "utf8");
  assert.match(discipleshipRoute, /readBoundedJson\(r,8192\)/);
  assert.doesNotMatch(discipleshipRoute, /await r\.json\(\)/);

  const enrollmentRoute = readFileSync("src/app/api/care/discipleship/enrollments/route.ts", "utf8");
  assert.match(enrollmentRoute, /readBoundedJson\(r,8192\)/);
  assert.match(enrollmentRoute, /b\.notes!==undefined&&\(typeof b\.notes!=="string"\|\|b\.notes\.length>2000\)/);
  assert.doesNotMatch(enrollmentRoute, /await r\.json\(\)/);

  const careMutationRoutes = [
    "src/app/api/care/cases/[id]/route.ts",
    "src/app/api/care/cases/[id]/notes/route.ts",
    "src/app/api/care/discipleship/enrollments/[id]/route.ts",
    "src/app/api/care/discipleship/enrollments/[id]/check-ins/route.ts",
    "src/app/api/care/prayer/[id]/route.ts",
  ];
  for (const routePath of careMutationRoutes) {
    const source = readFileSync(routePath, "utf8");
    assert.match(source, /readBoundedJson\(/, `${routePath} must use bounded JSON parsing`);
    assert.doesNotMatch(source, /await\s+(?:r|request)\.json\(\)/, `${routePath} must not parse unbounded JSON`);
  }

  for (const routePath of ["src/app/api/service-requests/route.ts", "src/app/api/service-requests/[id]/route.ts"]) {
    const source = readFileSync(routePath, "utf8");
    assert.match(source, /readBoundedJson\(r,16384\)/, `${routePath} must use a 16 KiB body limit`);
    assert.doesNotMatch(source, /await\s+r\.json\(\)/, `${routePath} must not parse unbounded JSON`);
  }

  for (const routePath of ["src/app/api/members/me/password/route.ts", "src/app/api/members/me/sessions/route.ts"]) {
    const source = readFileSync(routePath, "utf8");
    assert.match(source, /readBoundedJson\(request, 8192\)/, `${routePath} must use an 8 KiB body limit`);
    assert.doesNotMatch(source, /await\s+request\.json\(\)/, `${routePath} must not parse unbounded JSON`);
  }

  console.log("PASS bounded JSON parsing: parser edge cases and pastoral-care, discipleship, service-request and member security mutation endpoints");
}

void main().catch((error) => { console.error(error); process.exitCode = 1; });
