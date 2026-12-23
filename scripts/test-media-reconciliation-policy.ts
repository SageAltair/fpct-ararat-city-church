import assert from "node:assert/strict";
import { findQuarantinedMediaReference } from "../src/modules/media/application/media-reference-matching";

const filename = "4e5b0c34-89ab-4d8d-9a22-8d0b37a21d51.jpg";
const publicReference = { file_url: "/api/public/media/files/" + filename, is_public: true };
const privateReference = { file_url: "/api/media/files/" + filename, is_public: false };

assert.equal(findQuarantinedMediaReference([publicReference], filename, true, "supabase"), publicReference,
  "an exact public object path in the public bucket must match");
assert.equal(findQuarantinedMediaReference([privateReference], filename, false, "supabase"), privateReference,
  "an exact private object path in the private bucket must match");
assert.equal(findQuarantinedMediaReference([privateReference], filename, true, "supabase"), null,
  "a private-bucket reference must not protect an object in the public bucket");
assert.equal(findQuarantinedMediaReference([publicReference], filename, false, "supabase"), null,
  "a public-bucket reference must not protect an object in the private bucket");
assert.equal(findQuarantinedMediaReference([{
  file_url: "/api/media/files/archive/" + filename, is_public: false,
}], filename, false, "supabase"), null,
  "a matching basename under a different object path must not match");
assert.equal(findQuarantinedMediaReference([{
  file_url: "/api/media/files/" + filename, is_public: true,
}], filename, false, "supabase"), null,
  "conflicting visibility metadata must not protect an object in Supabase Storage");
assert.ok(findQuarantinedMediaReference([publicReference], filename, false, "local"),
  "local storage shares one namespace and must ignore visibility");
assert.equal(findQuarantinedMediaReference([{
  file_url: "/api/public/media/files/" + filename, is_public: true,
}], "another.jpg", true, "local"), null,
  "a different exact object path must not match in local storage");
assert.ok(findQuarantinedMediaReference([{
  file_url: "https://example.test/api/media/files/" + filename + "?download=1#preview", is_public: false,
}], filename, false, "supabase"),
  "query strings and fragments must not change the storage object identity");
assert.ok(findQuarantinedMediaReference([{
  file_url: "/api/media/files/4e5b0c34-89ab-4d8d-9a22-8d0b37a21d51%2Ejpg", is_public: false,
}], filename, false, "supabase"),
  "percent-encoded filename characters must resolve to the same object path");
assert.equal(findQuarantinedMediaReference([{
  file_url: "/api/media/files/%2F" + filename, is_public: false,
}], filename, false, "supabase"), null,
  "encoded path separators must be rejected");
assert.equal(findQuarantinedMediaReference([{
  file_url: "not a valid url with spaces / " + filename, is_public: false,
}], filename, false, "supabase"), null,
  "malformed or unsupported reference URLs must not protect an object");
assert.equal(findQuarantinedMediaReference([], filename, false, "local"), null,
  "an object with no reference must remain eligible for orphan cleanup");

console.log("PASS: 13 media reconciliation exact-path and bucket-identity checks.");
