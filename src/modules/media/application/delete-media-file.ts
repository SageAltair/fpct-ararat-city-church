import { randomUUID } from "node:crypto";
import { deleteMedia, getMediaAssetById } from "@/modules/media/infrastructure/repository";
import {
  deleteQuarantinedMedia,
  moveMediaToQuarantine,
  restoreMediaFromQuarantine,
} from "@/modules/media/infrastructure/storage";

const filenamePattern = /^[0-9a-f-]{36}\.(jpg|png|webp|gif|mp3|wav|ogg|mp4|webm|pdf)$/i;

export class MediaNotFoundError extends Error {}
export class MediaInUseError extends Error {}

export async function deleteMediaFile(id: string, actor: string) {
  const asset = await getMediaAssetById(id);
  if (!asset) throw new MediaNotFoundError("Media not found.");

  const filename = String(asset.file_url).split("/").pop() ?? "";
  if (!filenamePattern.test(filename)) throw new Error("Media file reference is invalid.");
  const isPublic = Boolean(asset.is_public);

  const quarantineFilename = `${filename}.${randomUUID()}.pending`;
  let moved = false;

  try {
    moved = await moveMediaToQuarantine(filename, quarantineFilename, isPublic);
    if (!moved) throw new MediaNotFoundError("Media file is missing from storage.");

    const deleted = await deleteMedia(id, actor);
    if (!deleted) throw new MediaNotFoundError("Media record changed before deletion.");

    try {
      await deleteQuarantinedMedia(quarantineFilename, isPublic);
    } catch {
      return { recordRemoved: true, fileCleanupPending: true };
    }

    return { recordRemoved: true, fileCleanupPending: false };
  } catch (error) {
    let restored = true;
    if (moved) {
      await restoreMediaFromQuarantine(filename, quarantineFilename, isPublic).catch((restoreError) => {
        restored = false;
        console.error("Could not restore quarantined media after failed deletion", restoreError);
      });
    }
    if (!restored) throw new Error("Media deletion failed and the original file could not be restored automatically.");
    if ((error as { code?: string })?.code === "MEDIA_REFERENCED_BY_CHURCH_SETTINGS") {
      throw new MediaInUseError("This file is used as the church logo or favicon. Update church settings before deleting it.");
    }
    throw error;
  }
}
