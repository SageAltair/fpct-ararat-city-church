import assert from "node:assert/strict";
import { config } from "dotenv";
import { randomUUID } from "node:crypto";

config({ path: ".env.staging.local", override: true });

async function main() {
  const stagingProjectRef = "hbwisnsgduwnphqrmcjp";
  const supabaseUrl = process.env.SUPABASE_URL ?? "";
  assert.ok(supabaseUrl.includes(stagingProjectRef), "Refusing to run: Supabase URL is not the known FPCT staging project.");
  assert.ok(process.env.DATABASE_URL, "Staging DATABASE_URL is missing.");
  assert.ok(!/localhost|127\.0\.0\.1/i.test(process.env.DATABASE_URL!), "Refusing to run against a local database.");
  assert.ok(process.env.SUPABASE_SECRET_KEY, "Staging storage secret is missing.");

  const { databasePool } = await import("../src/lib/auth/index");
  const { createMedia, getMediaAssetById } = await import("../src/modules/media/infrastructure/repository");
  const { deleteMediaFile } = await import("../src/modules/media/application/delete-media-file");
  const { recordMemberAudit } = await import("../src/modules/members/infrastructure/audit");
  const {
    mediaStorageBackend,
    saveMediaFile,
    readMediaFile,
    deleteMediaObject,
    listQuarantinedMedia,
    deleteQuarantinedMedia,
  } = await import("../src/modules/media/infrastructure/storage");

  assert.equal(mediaStorageBackend(), "supabase", "Staging test must use Supabase Storage, never local disk.");
  const filename = randomUUID() + ".jpg";
  const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  const marker = "fpct-task03-" + randomUUID();
  let assetId: string | null = null;

  try {
    const actor = await databasePool.query(
      `SELECT id FROM public."user" WHERE role IN ('super_admin','church_admin')
       ORDER BY CASE role WHEN 'super_admin' THEN 0 ELSE 1 END LIMIT 1`,
    );
    assert.ok(actor.rows[0]?.id, "Staging QA requires an existing authorized audit actor.");

    await saveMediaFile(filename, bytes, "image/jpeg", false);
    const asset = await createMedia({
      title: "Temporary FPCT staging media deletion QA",
      category: "general",
      description: "Synthetic Task 03 staging verification fixture",
      altText: "",
      isPublic: false,
      mediaType: "image",
      fileUrl: "/api/media/files/" + filename,
      mimeType: "image/jpeg",
      fileSize: bytes.length,
    }, actor.rows[0].id);
    assetId = asset.id;

    assert.deepEqual(await readMediaFile(filename, false), bytes, "Staging storage fixture must be readable before deletion.");
    const deletion = await deleteMediaFile(asset.id, actor.rows[0].id);
    assert.deepEqual(deletion, { recordRemoved: true, fileCleanupPending: false });
    assert.equal(await getMediaAssetById(asset.id), null, "Staging media row must be removed.");
    await assert.rejects(() => readMediaFile(filename, false), "Staging storage object must be permanently removed.");
    const mediaAudit = await databasePool.query(
      "SELECT count(*)::int AS count FROM app.audit_log WHERE action='media.deleted' AND resource='media' AND resource_id=$1",
      [asset.id],
    );
    assert.equal(mediaAudit.rows[0].count, 1, "Staging deletion must persist exactly one media audit event.");
    console.log("PASS: staging media deletion removed the row and private Supabase object and persisted one media audit event.");

    const client = await databasePool.connect();
    try {
      await client.query("BEGIN");
      const memberId = randomUUID();
      await recordMemberAudit(client, actor.rows[0].id, "member.audit_consistency_test", memberId, { qa_marker: marker });
      const audit = await client.query(
        "SELECT resource,resource_id,metadata->>'qa_marker' AS marker FROM app.audit_log WHERE action='member.audit_consistency_test' AND metadata->>'qa_marker'=$1",
        [marker],
      );
      assert.equal(audit.rows.length, 1, "Member audit helper must persist its event inside the transaction.");
      assert.equal(audit.rows[0].resource, "member", "Member audit event must use the canonical member resource.");
      assert.equal(audit.rows[0].resource_id, memberId, "Member audit event must retain its member ID.");
      await client.query("ROLLBACK");
      console.log("PASS: staging member audit helper persisted a canonical member event with the correct member ID (transaction rolled back).");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  } finally {
    if (assetId) {
      await databasePool.query("DELETE FROM app.media_assets WHERE id=$1", [assetId]).catch(() => undefined);
      await databasePool.query(
        "DELETE FROM app.audit_log WHERE resource='media' AND resource_id=$1 AND action IN ('media.created','media.deleted')",
        [assetId],
      ).catch(() => undefined);
    }
    await deleteMediaObject(filename, false).catch(() => undefined);
    const quarantined = await listQuarantinedMedia(false).catch(() => []);
    for (const item of quarantined.filter((entry) => entry.name.startsWith(filename + "."))) {
      await deleteQuarantinedMedia(item.name, false).catch(() => undefined);
    }
    await databasePool.end();
  }
}

main().catch((error) => {
  console.error("FAIL:", error?.message || error);
  process.exitCode = 1;
});
