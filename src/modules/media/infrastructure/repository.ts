import { databasePool } from "@/lib/auth";
import { recordContentAudit } from "@/modules/content/infrastructure/audit";

export async function listMedia(publicOnly = false) {
  const result = await databasePool.query(
    "SELECT * FROM app.media_assets WHERE ($1::boolean=false OR is_public=true) ORDER BY created_at DESC LIMIT 300",
    [publicOnly],
  );
  return result.rows;
}

export async function createMedia(values: Record<string, unknown>, actor: string) {
  const result = await databasePool.query(
    `INSERT INTO app.media_assets
      (title,description,category,media_type,file_url,mime_type,file_size_bytes,alt_text,is_public,uploaded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [
      values.title, values.description || null, values.category, values.mediaType, values.fileUrl,
      values.mimeType || null, values.fileSize || null, values.altText || null,
      values.isPublic === true, actor,
    ],
  );
  const asset = result.rows[0];
  await recordContentAudit(actor, "media.created", asset.id, { title: values.title, category: values.category });
  return asset;
}

export async function deleteMedia(id: string, actor: string) {
  const result = await databasePool.query(
    "DELETE FROM app.media_assets WHERE id=$1 RETURNING title,file_url",
    [id],
  );
  if (!result.rowCount) return null;
  await recordContentAudit(actor, "media.deleted", id, { title: result.rows[0].title });
  return result.rows[0];
}

export async function getMediaAsset(filename: string, publicOnly = false) {
  const result = await databasePool.query(
    "SELECT * FROM app.media_assets WHERE file_url IN ($1,$2) AND ($3::boolean=false OR is_public=true) LIMIT 1",
    ["/api/media/files/" + filename, "/api/public/media/files/" + filename, publicOnly],
  );
  return result.rows[0] ?? null;
}

export async function updateMediaVisibility(id: string, isPublic: boolean, actor: string) {
  const result = await databasePool.query(
    `UPDATE app.media_assets SET is_public=$2,
      file_url=regexp_replace(file_url,'^/api/(public/)?media/files/',
        CASE WHEN $2 THEN '/api/public/media/files/' ELSE '/api/media/files/' END)
     WHERE id=$1 RETURNING *`,
    [id, isPublic],
  );
  if (!result.rowCount) return null;
  await recordContentAudit(actor, "media.visibility_updated", id, { is_public: isPublic });
  return result.rows[0];
}
