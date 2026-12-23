import { moveMediaVisibility } from "@/modules/media/infrastructure/storage";
import {
  getMediaAssetById,
  updateMediaVisibility as persistMediaVisibility,
} from "@/modules/media/infrastructure/repository";

const filenamePattern = /^[0-9a-f-]{36}\.(jpg|png|webp|gif|mp3|wav|ogg|mp4|webm|pdf)$/i;

export class MediaVisibilityError extends Error {}
export class MediaVisibilityNotFoundError extends MediaVisibilityError {}
export class MediaVisibilityInUseError extends MediaVisibilityError {}

export async function changeMediaVisibility(id: string, isPublic: boolean, actor: string) {
  const asset = await getMediaAssetById(id);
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

    const updated = await persistMediaVisibility(id, isPublic, actor);
    if (!updated) throw new MediaVisibilityNotFoundError("Media record changed before visibility update.");
    return updated;
  } catch (error) {
    let restored = true;
    if (moved) {
      await moveMediaVisibility(filename, isPublic, previousVisibility).catch((rollbackError) => {
        restored = false;
        console.error("Could not restore media storage after failed visibility update", rollbackError);
      });
    }
    if (!restored) throw new Error("Visibility update failed and the original file could not be restored automatically.");
    if ((error as { code?: string })?.code === "MEDIA_REFERENCED_BY_CHURCH_SETTINGS") {
      throw new MediaVisibilityInUseError("This file is used as the church logo or favicon. Change church settings before making it private.");
    }
    throw error;
  }
}
