import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { access, mkdir, readFile, rename, unlink, utimes, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { persistOperationalFailure } from "@/lib/observability/operational-events";

const localDirectory = path.join(process.cwd(), "storage", "media");
const PUBLIC_BUCKET = process.env.SUPABASE_PUBLIC_MEDIA_BUCKET || "fpct-public-media";
const PRIVATE_BUCKET = process.env.SUPABASE_PRIVATE_MEDIA_BUCKET || "fpct-private-documents";

type StorageConfig = { url: string; key: string };
let cachedClient: { configKey: string; client: SupabaseClient } | null = null;

function storageConfig(): StorageConfig | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key && process.env.NODE_ENV !== "production") return null;
  if (!url || !key) {
    throw new Error("Supabase Storage configuration is incomplete. Set SUPABASE_URL and the server-only SUPABASE_SECRET_KEY.");
  }
  return { url: url.replace(/\/$/, ""), key };
}

function getSupabaseStorage() {
  const config = storageConfig();
  if (!config) return null;
  const configKey = `${config.url}:${config.key}`;
  if (!cachedClient || cachedClient.configKey !== configKey) {
    cachedClient = {
      configKey,
      client: createClient(config.url, config.key, {
        auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
      }),
    };
  }
  return cachedClient.client.storage;
}

function bucketName(isPublic: boolean) {
  return isPublic ? PUBLIC_BUCKET : PRIVATE_BUCKET;
}

function objectPath(filename: string) {
  if (!/^[a-zA-Z0-9._-]{1,180}$/.test(filename)) {
    throw new Error("Invalid media object name.");
  }
  return `media/${filename}`;
}

function quarantinePath(filename: string) {
  if (!/^[a-zA-Z0-9._-]{1,240}$/.test(filename)) {
    throw new Error("Invalid quarantine object name.");
  }
  return `media/.trash/${filename}`;
}

async function requireStorageData(
  data: Blob | null,
  operation: "download" | "quarantine" | "restore" | "visibility",
): Promise<Blob> {
  if (!data) {
    await persistOperationalFailure({ event: "media_storage_failed", operation });
    throw new Error("Storage returned no media object.");
  }
  return data;
}

function isMissingObject(error: unknown) {
  const value = error as { statusCode?: string | number; status?: number; message?: string };
  return String(value?.statusCode ?? value?.status ?? "") === "404"
    || /not found|object does not exist/i.test(value?.message || "");
}

async function throwStorageError(action: string, error: unknown): Promise<never> {
  const operation = action.startsWith("quarantine") ? "quarantine"
    : action.startsWith("visibility") ? "visibility"
      : action.startsWith("restore") ? "restore"
        : action.includes("download") ? "download"
          : action.includes("listing") ? "listing"
            : action.includes("deletion") || action.includes("cleanup") || action.includes("removal") ? "delete"
              : "upload";
  await persistOperationalFailure({ event: "media_storage_failed", operation });
  const message = error instanceof Error ? error.message : "Unknown storage error";
  throw new Error(`Supabase Storage ${action} failed: ${message}`);
}

export function mediaStorageBackend() {
  return getSupabaseStorage() ? "supabase" : "local";
}

/** Check that the configured storage backend and required buckets are reachable. */
export async function checkMediaStorageHealth(): Promise<boolean> {
  try {
    const storage = getSupabaseStorage();
    if (storage) {
      const { data, error } = await storage.listBuckets();
      if (error) throw error;
      const names = new Set((data ?? []).map((bucket) => bucket.name));
      if (!names.has(PUBLIC_BUCKET) || !names.has(PRIVATE_BUCKET)) {
        await persistOperationalFailure({ event: "health_check_failed", operation: "media_storage" });
        return false;
      }
      return true;
    }

    try {
      await access(localDirectory, constants.R_OK | constants.W_OK | constants.X_OK);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      await access(process.cwd(), constants.W_OK | constants.X_OK);
    }
    return true;
  } catch {
    await persistOperationalFailure({ event: "health_check_failed", operation: "media_storage" });
    return false;
  }
}

export async function saveMediaFile(
  filename: string,
  bytes: Uint8Array,
  contentType: string,
  isPublic = false,
) {
  const storage = getSupabaseStorage();
  if (storage) {
    const { error } = await storage.from(bucketName(isPublic)).upload(objectPath(filename), bytes, {
      contentType,
      cacheControl: isPublic ? "3600" : "0",
      upsert: false,
    });
    if (error) await throwStorageError("upload", error);
    return;
  }

  try {
    await mkdir(localDirectory, { recursive: true });
    await writeFile(path.join(localDirectory, filename), bytes, { flag: "wx" });
  } catch {
    await persistOperationalFailure({ event: "media_storage_failed", operation: "upload" });
    throw new Error("Local media upload failed.");
  }
}

export async function readMediaFile(filename: string, isPublic = false): Promise<Buffer> {
  const storage = getSupabaseStorage();
  if (storage) {
    const { data, error } = await storage.from(bucketName(isPublic)).download(objectPath(filename));
    if (error) await throwStorageError("download", error);
    const fileData = await requireStorageData(data, "download");
    return Buffer.from(await fileData.arrayBuffer());
  }
  try {
    return await readFile(path.join(localDirectory, filename));
  } catch {
    await persistOperationalFailure({ event: "media_storage_failed", operation: "download" });
    throw new Error("Local media download failed.");
  }
}

export async function moveMediaToQuarantine(
  filename: string,
  quarantineFilename: string,
  isPublic = false,
): Promise<boolean> {
  const storage = getSupabaseStorage();
  if (storage) {
    const bucket = storage.from(bucketName(isPublic));
    const { data, error } = await bucket.download(objectPath(filename));
    if (error) {
      if (isMissingObject(error)) return false;
      await throwStorageError("quarantine download", error);
    }
    const fileData = await requireStorageData(data, "quarantine");

    const { error: uploadError } = await bucket.upload(quarantinePath(quarantineFilename), fileData, {
      contentType: fileData.type || "application/octet-stream",
      upsert: false,
    });
    if (uploadError) await throwStorageError("quarantine upload", uploadError);

    const { error: deleteError } = await bucket.remove([objectPath(filename)]);
    if (deleteError) {
      await bucket.remove([quarantinePath(quarantineFilename)]).catch(() => undefined);
      await throwStorageError("quarantine source removal", deleteError);
    }
    return true;
  }

  const source = path.join(localDirectory, filename);
  const destination = path.join(localDirectory, ".trash", quarantineFilename);
  await mkdir(path.dirname(destination), { recursive: true });
  try {
    await rename(source, destination);
    try {
      const quarantinedAt = new Date();
      await utimes(destination, quarantinedAt, quarantinedAt);
    } catch (timestampError) {
      await rename(destination, source).catch(() => undefined);
      throw timestampError;
    }
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    await persistOperationalFailure({ event: "media_storage_failed", operation: "quarantine" });
    throw error;
  }
}

export async function restoreMediaFromQuarantine(
  filename: string,
  quarantineFilename: string,
  isPublic = false,
) {
  const storage = getSupabaseStorage();
  if (storage) {
    const bucket = storage.from(bucketName(isPublic));
    const { data, error } = await bucket.download(quarantinePath(quarantineFilename));
    if (error) await throwStorageError("quarantine restore download", error);
    const fileData = await requireStorageData(data, "restore");

    const { error: uploadError } = await bucket.upload(objectPath(filename), fileData, {
      contentType: fileData.type || "application/octet-stream",
      upsert: false,
    });
    if (uploadError) await throwStorageError("quarantine restore upload", uploadError);

    const { error: deleteError } = await bucket.remove([quarantinePath(quarantineFilename)]);
    if (deleteError) {
      await bucket.remove([objectPath(filename)]).catch(() => undefined);
      await throwStorageError("quarantine restore cleanup", deleteError);
    }
    return;
  }

  const source = path.join(localDirectory, ".trash", quarantineFilename);
  const destination = path.join(localDirectory, filename);
  await mkdir(path.dirname(destination), { recursive: true });
  try {
    await rename(source, destination);
  } catch {
    await persistOperationalFailure({ event: "media_storage_failed", operation: "restore" });
    throw new Error("Local media restore failed.");
  }
}

export async function deleteQuarantinedMedia(quarantineFilename: string, isPublic = false) {
  const storage = getSupabaseStorage();
  if (storage) {
    const { error } = await storage.from(bucketName(isPublic)).remove([quarantinePath(quarantineFilename)]);
    if (error) await throwStorageError("quarantine deletion", error);
    return;
  }
  try {
    await unlink(path.join(localDirectory, ".trash", quarantineFilename));
  } catch {
    await persistOperationalFailure({ event: "media_storage_failed", operation: "delete" });
    throw new Error("Local quarantined media deletion failed.");
  }
}

export async function deleteMediaObject(filename: string, isPublic = false) {
  const storage = getSupabaseStorage();
  if (storage) {
    const { error } = await storage.from(bucketName(isPublic)).remove([objectPath(filename)]);
    if (error) await throwStorageError("deletion", error);
    return;
  }
  try {
    await unlink(path.join(localDirectory, filename));
  } catch {
    await persistOperationalFailure({ event: "media_storage_failed", operation: "delete" });
    throw new Error("Local media deletion failed.");
  }
}

/** Move an existing asset between the public and private buckets without losing its bytes. */
export async function moveMediaVisibility(filename: string, fromPublic: boolean, toPublic: boolean) {
  if (fromPublic === toPublic) return;
  const storage = getSupabaseStorage();
  if (!storage) return;

  const source = storage.from(bucketName(fromPublic));
  const destination = storage.from(bucketName(toPublic));
  const { data, error } = await source.download(objectPath(filename));
  if (error) await throwStorageError("visibility change download", error);
  const fileData = await requireStorageData(data, "visibility");

  const { error: uploadError } = await destination.upload(objectPath(filename), fileData, {
    contentType: fileData.type || "application/octet-stream",
    cacheControl: toPublic ? "3600" : "0",
    upsert: false,
  });
  if (uploadError) await throwStorageError("visibility change upload", uploadError);

  const { error: deleteError } = await source.remove([objectPath(filename)]);
  if (deleteError) {
    await destination.remove([objectPath(filename)]).catch(() => undefined);
    await throwStorageError("visibility change source cleanup", deleteError);
  }
}

export type QuarantinedMediaObject = { name: string; createdAt: string };

export async function listQuarantinedMedia(isPublic = false): Promise<QuarantinedMediaObject[]> {
  const storage = getSupabaseStorage();
  if (storage) {
    const bucket = storage.from(bucketName(isPublic));
    const results: QuarantinedMediaObject[] = [];
    for (let offset = 0; offset < 5000; offset += 100) {
      const { data, error } = await bucket.list("media/.trash", {
        limit: 100,
        offset,
        sortBy: { column: "created_at", order: "asc" },
      });
      if (error) await throwStorageError("quarantine listing", error);
      for (const item of data || []) {
        if (!item.id || !item.name) continue;
        results.push({
          name: item.name,
          createdAt: item.created_at || item.updated_at || new Date().toISOString(),
        });
      }
      if (!data || data.length < 100) break;
    }
    return results;
  }

  const directory = path.join(localDirectory, ".trash");
  let entries;
  try { entries = await (await import("node:fs/promises")).readdir(directory, { withFileTypes: true }); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const results: QuarantinedMediaObject[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const info = await (await import("node:fs/promises")).stat(path.join(directory, entry.name));
    results.push({ name: entry.name, createdAt: info.mtime.toISOString() });
  }
  return results;
}
