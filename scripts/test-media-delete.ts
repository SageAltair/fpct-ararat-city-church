import assert from "node:assert/strict";
import { config } from "dotenv";
import { randomUUID } from "node:crypto";
config({ path: ".env.local" });

async function main() {
  const storageKeys = ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_PUBLIC_MEDIA_BUCKET", "SUPABASE_PRIVATE_MEDIA_BUCKET"];
  const saved = new Map(storageKeys.map((key) => [key, process.env[key]]));
  for (const key of storageKeys) delete process.env[key];

  const { databasePool } = await import("../src/lib/auth/index");
  const { createMedia, getMediaAssetById } = await import("../src/modules/media/infrastructure/repository");
  const { deleteMediaFile } = await import("../src/modules/media/application/delete-media-file");
  const { saveMediaFile, readMediaFile, deleteMediaObject, listQuarantinedMedia, deleteQuarantinedMedia } = await import("../src/modules/media/infrastructure/storage");
  const filename = randomUUID() + ".jpg";
  const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  let assetId: string | null = null;
  try {
    const actor = await databasePool.query(`SELECT id FROM public."user" WHERE role IN ('super_admin','church_admin') ORDER BY CASE role WHEN 'super_admin' THEN 0 ELSE 1 END LIMIT 1`);
    assert.ok(actor.rows[0]?.id, "local QA needs an existing authorized audit actor");
    await saveMediaFile(filename, bytes, "image/jpeg", false);
    const asset = await createMedia({
      title: "Temporary media deletion QA",
      category: "general",
      description: "Synthetic local-only deletion test",
      altText: "",
      isPublic: false,
      mediaType: "image",
      fileUrl: "/api/media/files/" + filename,
      mimeType: "image/jpeg",
      fileSize: bytes.length,
    }, actor.rows[0].id);
    assetId = asset.id;
    assert.deepEqual(await readMediaFile(filename, false), bytes, "uploaded fixture must be readable before deletion");

    const result = await deleteMediaFile(asset.id, actor.rows[0].id);
    assert.deepEqual(result, { recordRemoved: true, fileCleanupPending: false });
    assert.equal(await getMediaAssetById(asset.id), null, "media metadata row must be removed");
    await assert.rejects(() => readMediaFile(filename, false), "original storage object must be deleted");
    const audit = await databasePool.query("SELECT count(*)::int AS count FROM app.audit_log WHERE action='media.deleted' AND resource='media' AND resource_id=$1", [asset.id]);
    assert.equal(audit.rows[0].count, 1, "media deletion must leave one audit event");
    console.log("PASS: local media deletion removed the database record and storage object and wrote one audit event.");
  } finally {
    if (assetId) await databasePool.query("DELETE FROM app.media_assets WHERE id=$1", [assetId]).catch(() => undefined);
    await deleteMediaObject(filename, false).catch(() => undefined);
    const quarantined = await listQuarantinedMedia().catch(() => []);
    for (const item of quarantined.filter((entry) => entry.name.startsWith(filename + "."))) {
      await deleteQuarantinedMedia(item.name, false).catch(() => undefined);
    }
    await databasePool.end();
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

main().catch((error) => {
  console.error("FAIL:", error?.message || error);
  process.exitCode = 1;
});
