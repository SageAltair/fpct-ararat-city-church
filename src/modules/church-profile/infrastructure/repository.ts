import { databasePool } from "@/lib/auth";

const fields = "church_name,abbreviation,location,primary_contact_name,primary_contact_phone,secondary_contact_name,secondary_contact_phone,contact_email,website_url,motto_en,motto_sw,vision_en,vision_sw,mission_en,mission_sw,identity_en,identity_sw,default_locale,description_en,description_sw,address_line,whatsapp_phone,facebook_url,instagram_url,youtube_url,service_schedule_en,service_schedule_sw,logo_url,favicon_url,timezone,updated_at";
export async function getChurchSettings() {
 const result=await databasePool.query("SELECT "+fields+" FROM app.church_settings WHERE id=1");
 return result.rows[0]??null;
}
export async function updateChurchSettings(values:Record<string,unknown>,actor:string) {
 const client=await databasePool.connect();
 try {
  await client.query("BEGIN");
  await client.query("SELECT id FROM app.church_settings WHERE id=1 FOR UPDATE");
  const brandUrls = [values.logo_url, values.favicon_url].filter((value): value is string => typeof value === "string" && value.length > 0);
  if (brandUrls.length) {
   const assets = await client.query(
    "SELECT file_url,is_public,mime_type FROM app.media_assets WHERE file_url=ANY($1::text[]) FOR SHARE",
    [brandUrls],
   );
   const validUrls = new Set(assets.rows
    .filter((asset) => asset.is_public === true && ["image/jpeg","image/png","image/webp"].includes(asset.mime_type))
    .map((asset) => asset.file_url));
   if (brandUrls.some((url) => !validUrls.has(url))) {
    throw Object.assign(new Error("CHURCH_BRAND_MEDIA_INVALID"), { code: "CHURCH_BRAND_MEDIA_INVALID" });
   }
  }
  const result=await client.query(
   "UPDATE app.church_settings SET church_name=$1,abbreviation=$2,location=$3,primary_contact_name=$4,primary_contact_phone=$5,secondary_contact_name=$6,secondary_contact_phone=$7,contact_email=$8,website_url=$9,motto_en=$10,motto_sw=$11,vision_en=$12,vision_sw=$13,mission_en=$14,mission_sw=$15,identity_en=$16,identity_sw=$17,default_locale=$18,description_en=$19,description_sw=$20,address_line=$21,whatsapp_phone=$22,facebook_url=$23,instagram_url=$24,youtube_url=$25,service_schedule_en=$26,service_schedule_sw=$27,logo_url=$28,favicon_url=$29,timezone=$30,updated_by=$31 WHERE id=1 RETURNING "+fields,
   [values.church_name,values.abbreviation,values.location,values.primary_contact_name||null,values.primary_contact_phone||null,values.secondary_contact_name||null,values.secondary_contact_phone||null,values.contact_email||null,values.website_url||null,values.motto_en,values.motto_sw,values.vision_en,values.vision_sw,values.mission_en,values.mission_sw,values.identity_en,values.identity_sw,values.default_locale,values.description_en,values.description_sw,values.address_line||null,values.whatsapp_phone||null,values.facebook_url||null,values.instagram_url||null,values.youtube_url||null,values.service_schedule_en,values.service_schedule_sw,values.logo_url||null,values.favicon_url||null,values.timezone,actor],
  );
  if(!result.rows[0])throw new Error("Church settings have not been initialized.");
  await client.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'church_settings.updated','church_settings','1',$2::jsonb)",[actor,JSON.stringify({fields:Object.keys(values)})]);
  await client.query("COMMIT");
  return result.rows[0];
 } catch(error){await client.query("ROLLBACK").catch(()=>undefined);throw error;}
 finally{client.release();}
}
