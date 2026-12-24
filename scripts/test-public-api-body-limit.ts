import assert from "node:assert/strict";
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

  console.log("PASS bounded JSON parsing: valid, declared-size, streamed-size, malformed and empty bodies");
}

void main().catch((error) => { console.error(error); process.exitCode = 1; });
