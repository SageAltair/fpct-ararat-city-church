import { databasePool } from "@/lib/auth";
import type { PoolClient } from "pg";


export async function recordMediaAudit(actor: string, action: string, resourceId: string, metadata: Record<string, unknown> = {}, client?: import("pg").PoolClient) {
  const db = client ?? databasePool;
  await db.query(
    "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,$2,'media',$3,$4::jsonb)",
    [actor, action, resourceId, JSON.stringify(metadata)],
  );
}

/** Serialize storage mutations for one media row across the storage and database steps. */
export async function withMediaMutationLock<T>(id: string, operation: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", ["fpct:media:" + id]);
    const result = await operation(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
export async function listMedia(publicOnly = false) {
  const result = await databasePool.query(
    "SELECT * FROM app.media_assets WHERE ($1::boolean=false OR is_public=true) ORDER BY created_at DESC LIMIT 300",
    [publicOnly],
  );
  return result.rows;
}

/** Public resource listings must not treat the church's logo/favicon as downloadable publications. */
export async function listPublicLibraryMedia() {
  const result = await databasePool.query(
    `SELECT media.*
     FROM app.media_assets media
     WHERE media.is_public=true
       AND NOT EXISTS (
         SELECT 1
         FROM app.church_settings settings
         WHERE settings.id=1
           AND (settings.logo_url=media.file_url OR settings.favicon_url=media.file_url)
       )
     ORDER BY media.created_at DESC
     LIMIT 300`,
  );
  return result.rows;
}

export async function createMedia(values: Record<string, unknown>, actor: string) {
  if (values.isPublic === true && (!values.rightsAttestation || typeof values.rightsAttestation !== "object")) {
    throw new Error("Rights evidence is required before public publishing.");
  }
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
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
    await recordMediaAudit(actor, "media.created", asset.id, { title: values.title, category: values.category }, client);
    if (values.isPublic === true && values.rightsAttestation && typeof values.rightsAttestation === "object") {
      await recordMediaAudit(actor, "media.rights_attested", asset.id, values.rightsAttestation as Record<string, unknown>, client);
    }
    await client.query("COMMIT");
    return asset;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function getMediaAssetById(id: string, client?: PoolClient) {
  const db = client ?? databasePool;
  const result = await db.query(
    "SELECT id,title,file_url,is_public FROM app.media_assets WHERE id=$1",
    [id],
  );
  return result.rows[0] ?? null;
}

export async function listMediaReferences(filenames: string[]) {
  if (!filenames.length) return [];
  const result = await databasePool.query(
    "SELECT id,file_url,is_public FROM app.media_assets WHERE regexp_replace(file_url,'^.*/','')=ANY($1::text[])",
    [filenames],
  );
  return result.rows as Array<{ id: string; file_url: string; is_public: boolean }>;
}

export async function recordMediaQuarantineReconciliation(actor: string, filename: string, action: "restore" | "delete") {
  await databasePool.query(
    "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,$2,'media',$3,$4::jsonb)",
    [actor, action === "restore" ? "media.quarantine_restored" : "media.quarantine_deleted", filename, JSON.stringify({ action })],
  );
}

export async function deleteMedia(id: string, actor: string, transactionClient?: PoolClient) {
  const client = transactionClient ?? await databasePool.connect();
  const ownsTransaction = !transactionClient;
  try {
    if (ownsTransaction) await client.query("BEGIN");
    // Serialize brand-setting edits with media deletion. Lock church settings first.
    await client.query("SELECT id FROM app.church_settings WHERE id=1 FOR UPDATE");
    const current = await client.query(
      "SELECT id,title,file_url,is_public FROM app.media_assets WHERE id=$1 FOR UPDATE",
      [id],
    );
    if (!current.rowCount) {
      if (ownsTransaction) await client.query("ROLLBACK");
      return null;
    }
    const settings = await client.query("SELECT logo_url,favicon_url FROM app.church_settings WHERE id=1");
    if ([settings.rows[0]?.logo_url, settings.rows[0]?.favicon_url].includes(current.rows[0].file_url)) {
      throw Object.assign(new Error("MEDIA_REFERENCED_BY_CHURCH_SETTINGS"), { code: "MEDIA_REFERENCED_BY_CHURCH_SETTINGS" });
    }
    const result = await client.query(
      "DELETE FROM app.media_assets WHERE id=$1 RETURNING id,title,file_url,is_public",
      [id],
    );
    if (!result.rows[0]) {
      if (ownsTransaction) await client.query("ROLLBACK");
      return null;
    }
    await recordMediaAudit(actor, "media.deleted", id, { title: result.rows[0].title }, client);
    if (ownsTransaction) await client.query("COMMIT");
    return result.rows[0];
  } catch (error) {
    if (ownsTransaction) await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    if (ownsTransaction) client.release();
  }
}

export async function getMediaAsset(filename: string, publicOnly = false) {
  const result = await databasePool.query(
    "SELECT * FROM app.media_assets WHERE file_url IN ($1,$2) AND ($3::boolean=false OR is_public=true) LIMIT 1",
    ["/api/media/files/" + filename, "/api/public/media/files/" + filename, publicOnly],
  );
  return result.rows[0] ?? null;
}

export async function updateMediaVisibility(id: string, isPublic: boolean, actor: string, transactionClient?: PoolClient) {
  const client = transactionClient ?? await databasePool.connect();
  const ownsTransaction = !transactionClient;
  try {
    if (ownsTransaction) await client.query("BEGIN");
    await client.query("SELECT id FROM app.church_settings WHERE id=1 FOR UPDATE");
    const current = await client.query("SELECT file_url FROM app.media_assets WHERE id=$1 FOR UPDATE", [id]);
    if (!current.rowCount) {
      if (ownsTransaction) await client.query("ROLLBACK");
      return null;
    }
    if (!isPublic) {
      const references = await client.query(
        "SELECT 1 FROM app.church_settings WHERE id=1 AND (logo_url=$1 OR favicon_url=$1) LIMIT 1",
        [current.rows[0].file_url],
      );
      if (references.rowCount) {
        throw Object.assign(new Error("MEDIA_REFERENCED_BY_CHURCH_SETTINGS"), { code: "MEDIA_REFERENCED_BY_CHURCH_SETTINGS" });
      }
    }
    const result = await client.query(
      `UPDATE app.media_assets SET is_public=$2,
        file_url=regexp_replace(file_url,'^/api/(public/)?media/files/',
          CASE WHEN $2 THEN '/api/public/media/files/' ELSE '/api/media/files/' END)
       WHERE id=$1 RETURNING *`,
      [id, isPublic],
    );
    if (!result.rowCount) {
      if (ownsTransaction) await client.query("ROLLBACK");
      return null;
    }
    await recordMediaAudit(actor, "media.visibility_updated", id, { is_public: isPublic }, client);
    if (ownsTransaction) await client.query("COMMIT");
    return result.rows[0];
  } catch (error) {
    if (ownsTransaction) await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    if (ownsTransaction) client.release();
  }
}


export async function listMediaPage(requestedPage = 1, requestedPageSize = 24) {
  const pageSize = Math.max(1, Math.min(100, Math.floor(requestedPageSize) || 24));
  const counts = await databasePool.query(
    "SELECT count(*)::int AS total, count(*) FILTER (WHERE is_public=true)::int AS public_total FROM app.media_assets",
  );
  const total = Number(counts.rows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.floor(requestedPage) || 1), totalPages);
  const result = await databasePool.query(
    "SELECT * FROM app.media_assets ORDER BY created_at DESC, id DESC LIMIT $1 OFFSET $2",
    [pageSize, (page - 1) * pageSize],
  );
  return {
    media: result.rows,
    total,
    publicTotal: Number(counts.rows[0]?.public_total ?? 0),
    page,
    pageSize,
    totalPages,
  };
}
