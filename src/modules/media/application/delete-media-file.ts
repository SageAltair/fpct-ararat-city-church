import { mkdir, rename, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { deleteMedia, getMediaAssetById } from "@/modules/media/infrastructure/repository";

const filenamePattern=/^[0-9a-f-]{36}\.(jpg|png|webp|gif|mp3|wav|ogg|mp4|webm|pdf)$/i;
export class MediaNotFoundError extends Error {}
export async function deleteMediaFile(id:string,actor:string){
 const asset=await getMediaAssetById(id);
 if(!asset)throw new MediaNotFoundError("Media not found.");
 const filename=String(asset.file_url).split("/").pop()??"";
 if(!filenamePattern.test(filename))throw new Error("Media file reference is invalid.");
 const source=path.join(process.cwd(),"storage","media",filename);
 const quarantine=path.join(process.cwd(),"storage","media",".trash",filename+"."+randomUUID()+".pending");
 let moved=false;
 try{
  await mkdir(path.dirname(quarantine),{recursive:true});
  try{await rename(source,quarantine);moved=true;}catch(error){if((error as NodeJS.ErrnoException).code!=="ENOENT")throw error;}
  const deleted=await deleteMedia(id,actor);
  if(!deleted){if(moved)await rename(quarantine,source);throw new MediaNotFoundError("Media record changed before deletion.");}
  if(moved){
   try{await unlink(quarantine);}catch{return {deleted:true,fileCleanupPending:true};}
  }
  return {deleted:true,fileCleanupPending:false};
 }catch(error){
  if(moved)await rename(quarantine,source).catch(restoreError=>console.error("Could not restore quarantined media after failed deletion",restoreError));
  throw error;
 }
}