import type { PoolClient } from "pg";
import { moveMediaVisibility } from "@/modules/media/infrastructure/storage";
import {
  getMediaAssetById,
  updateMediaVisibility as persistMediaVisibility,
  withMediaMutationLock,
  recordMediaAudit,
} from "@/modules/media/infrastructure/repository";

const filenamePattern = /^[0-9a-f-]{36}\.(jpg|png|webp|gif|mp3|wav|ogg|mp4|webm|pdf)$/i;

export class MediaVisibilityError extends Error {}
export class MediaVisibilityNotFoundError extends MediaVisibilityError {}
export class MediaVisibilityInUseError extends MediaVisibilityError {}

async function changeMediaVisibilityUnlocked(
  id: string,
  isPublic: boolean,
  actor: string,
  client: PoolClient,
  rightsAttestation?: Record<string, unknown>,
) {
  const asset = await getMediaAssetById(id, client);
  if (!asset) throw new MediaVisibilityNotFoundError("Media not found.");

  const filename = String(asset.file_url).split("/").pop() ?? "";
  if (!filenamePattern.test(filename)) throw new MediaVisibilityError("Media file reference is invalid.");

  const previousVisibility = Boolean(asset.is_public);
  let moved = false;
  try {
    if (previousVisibility !== isPublic) {
      await moveMediaVisibility(filename, previousVisibility, isPublic);
      moved = true;
    }

    const updated = await persistMediaVisibility(id, isPublic, actor, client);
    if (!updated) throw new MediaVisibilityNotFoundError("Media record changed before visibility update.");
    if (isPublic && rightsAttestation) {
      await recordMediaAudit(actor, "media.rights_attested", id, rightsAttestation, client);
    }
    return { updated, filename, previousVisibility, moved };
  } catch (error) {
    if (moved) {
      await moveMediaVisibility(filename, isPublic, previousVisibility).catch((rollbackError) => {
        console.error("Media visibility operation failed and storage rollback also failed.", rollbackError);
        throw new Error("Visibility update failed and the original file could not be restored automatically.");
      });
    }
    throw error;
  }
}

export async function changeMediaVisibility(
  id: string,
  isPublic: boolean,
  actor: string,
  rightsAttestation?: Record<string, unknown>,
) {
  if (isPublic && !rightsAttestation) {
    throw new MediaVisibilityError("Rights evidence is required before public publishing.");
  }
  const movement: { value: { filename: string; previousVisibility: boolean } | null } = { value: null };
  try {
    const result = await withMediaMutationLock(id, async (client) => {
      const outcome = await changeMediaVisibilityUnlocked(id, isPublic, actor, client, rightsAttestation);
      if (outcome.moved) movement.value = { filename: outcome.filename, previousVisibility: outcome.previousVisibility };
      return outcome.updated;
    });
    return result;
  } catch (error) {
    // Compensate if PostgreSQL rejects COMMIT after the storage object moved.
    if (movement.value) {
      const rollback = movement.value;
      await moveMediaVisibility(rollback.filename, isPublic, rollback.previousVisibility).catch((rollbackError) => {
        console.error("Media visibility database operation failed and storage rollback also failed.", rollbackError);
        throw new Error("Visibility update failed and the original file could not be restored automatically.");
      });
    }
    if ((error as { code?: string })?.code === "MEDIA_REFERENCED_BY_CHURCH_SETTINGS") {
      throw new MediaVisibilityInUseError("This file is used as the church logo or favicon. Change church settings before making it private.");
    }
    throw error;
  }
}
