import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { mkdir, readFile, rename, unlink, utimes, writeFile } from "node:fs/promises";
import path from "node:path";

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

function isMissingObject(error: unknown) {
  const value = error as { statusCode?: string | number; status?: number; message?: string };
  return String(value?.statusCode ?? value?.status ?? "") === "404"
    || /not found|object does not exist/i.test(value?.message || "");
}

function throwStorageError(action: string, error: unknown): never {
  const message = error instanceof Error ? error.message : "Unknown storage error";
  throw new Error(`Supabase Storage ${action} failed: ${message}`);
}

export function mediaStorageBackend() {
  return getSupabaseStorage() ? "supabase" : "local";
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
    if (error) throwStorageError("upload", error);
    return;
  }

  await mkdir(localDirectory, { recursive: true });
  await writeFile(path.join(localDirectory, filename), bytes, { flag: "wx" });
}

export async function readMediaFile(filename: string, isPublic = false): Promise<Buffer> {
  const storage = getSupabaseStorage();
  if (storage) {
    const { data, error } = await storage.from(bucketName(isPublic)).download(objectPath(filename));
    if (error) throwStorageError("download", error);
    return Buffer.from(await data.arrayBuffer());
  }
  return readFile(path.join(localDirectory, filename));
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
      throwStorageError("quarantine download", error);
    }

    const { error: uploadError } = await bucket.upload(quarantinePath(quarantineFilename), data, {
      contentType: data.type || "application/octet-stream",
      upsert: false,
    });
    if (uploadError) throwStorageError("quarantine upload", uploadError);

    const { error: deleteError } = await bucket.remove([objectPath(filename)]);
    if (deleteError) {
      await bucket.remove([quarantinePath(quarantineFilename)]).catch(() => undefined);
      throwStorageError("quarantine source removal", deleteError);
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
    if (error) throwStorageError("quarantine restore download", error);

    const { error: uploadError } = await bucket.upload(objectPath(filename), data, {
      contentType: data.type || "application/octet-stream",
      upsert: false,
    });
    if (uploadError) throwStorageError("quarantine restore upload", uploadError);

    const { error: deleteError } = await bucket.remove([quarantinePath(quarantineFilename)]);
    if (deleteError) {
      await bucket.remove([objectPath(filename)]).catch(() => undefined);
      throwStorageError("quarantine restore cleanup", deleteError);
    }
    return;
  }

  const source = path.join(localDirectory, ".trash", quarantineFilename);
  const destination = path.join(localDirectory, filename);
  await mkdir(path.dirname(destination), { recursive: true });
  await rename(source, destination);
}

export async function deleteQuarantinedMedia(quarantineFilename: string, isPublic = false) {
  const storage = getSupabaseStorage();
  if (storage) {
    const { error } = await storage.from(bucketName(isPublic)).remove([quarantinePath(quarantineFilename)]);
    if (error) throwStorageError("quarantine deletion", error);
    return;
  }
  await unlink(path.join(localDirectory, ".trash", quarantineFilename));
}

export async function deleteMediaObject(filename: string, isPublic = false) {
  const storage = getSupabaseStorage();
  if (storage) {
    const { error } = await storage.from(bucketName(isPublic)).remove([objectPath(filename)]);
    if (error) throwStorageError("deletion", error);
    return;
  }
  await unlink(path.join(localDirectory, filename));
}

/** Move an existing asset between the public and private buckets without losing its bytes. */
export async function moveMediaVisibility(filename: string, fromPublic: boolean, toPublic: boolean) {
  if (fromPublic === toPublic) return;
  const storage = getSupabaseStorage();
  if (!storage) return;

  const source = storage.from(bucketName(fromPublic));
  const destination = storage.from(bucketName(toPublic));
  const { data, error } = await source.download(objectPath(filename));
  if (error) throwStorageError("visibility change download", error);

  const { error: uploadError } = await destination.upload(objectPath(filename), data, {
    contentType: data.type || "application/octet-stream",
    cacheControl: toPublic ? "3600" : "0",
    upsert: false,
  });
  if (uploadError) throwStorageError("visibility change upload", uploadError);

  const { error: deleteError } = await source.remove([objectPath(filename)]);
  if (deleteError) {
    await destination.remove([objectPath(filename)]).catch(() => undefined);
    throwStorageError("visibility change source cleanup", deleteError);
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
      if (error) throwStorageError("quarantine listing", error);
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
