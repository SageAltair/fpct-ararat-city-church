import assert from "node:assert/strict";
import { config } from "dotenv";
import { parseMediaRightsAttestation } from "../src/modules/media/application/media-rights-policy";

const base = {
  basis: "church_authored",
  rightsHolder: "FPCT Ararat City Church",
  evidenceReference: "Church authorship approval record ACC-CONTENT-01",
  permissionDate: "",
  distributionScope: "Public online distribution on the church website",
  confirmed: true,
};

assert.deepEqual(parseMediaRightsAttestation(base), {
  basis: "church_authored",
  rightsHolder: "FPCT Ararat City Church",
  evidenceReference: "Church authorship approval record ACC-CONTENT-01",
  permissionDate: null,
  distributionScope: "Public online distribution on the church website",
  confirmed: true,
});
assert.equal(parseMediaRightsAttestation({ ...base, confirmed: false }), null);
assert.equal(parseMediaRightsAttestation({ ...base, evidenceReference: "" }), null);
assert.equal(parseMediaRightsAttestation({ ...base, distributionScope: "Internal staff use only" }), null);
assert.equal(parseMediaRightsAttestation({ ...base, basis: "unknown" }), null);
assert.equal(parseMediaRightsAttestation({ ...base, rightsHolder: "x" }), null);
assert.equal(parseMediaRightsAttestation({ ...base, evidenceReference: "ab" }), null);

const publicDomain = parseMediaRightsAttestation({
  ...base,
  basis: "public_domain",
  rightsHolder: "Original author / source",
  evidenceReference: "Public domain catalogue record 123",
});
assert.ok(publicDomain);
assert.equal(publicDomain.basis, "public_domain");

assert.equal(parseMediaRightsAttestation({
  ...base,
  basis: "written_permission",
}), null);
assert.equal(parseMediaRightsAttestation({
  ...base,
  basis: "written_permission",
  permissionDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
}), null);
const writtenPermission = parseMediaRightsAttestation({
  ...base,
  basis: "written_permission",
  permissionDate: "2026-12-20",
});
assert.ok(writtenPermission);
assert.equal(writtenPermission.permissionDate, "2026-12-20");

async function testPublishingGuards() {
  config({ path: ".env.local" });
  const { changeMediaVisibility, MediaVisibilityError } = await import("../src/modules/media/application/update-media-visibility");
  const { createMedia } = await import("../src/modules/media/infrastructure/repository");
  await assert.rejects(
    () => changeMediaVisibility("00000000-0000-4000-8000-000000000000", true, "synthetic-actor"),
    MediaVisibilityError,
    "application visibility changes must reject public publishing without rights evidence before touching storage or the database",
  );
  await assert.rejects(
    () => createMedia({ isPublic: true }, "synthetic-actor"),
    /Rights evidence is required/,
    "repository creation must reject public records without an attestation before opening a database connection",
  );
  const { databasePool } = await import("../src/lib/auth/index");
  await databasePool.end();
}

testPublishingGuards().then(() => {
  console.log("MEDIA_RIGHTS_POLICY_PASS: valid attestations accepted; incomplete evidence rejected; application and repository publishing guards enforced");
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
