import { databasePool } from "@/lib/auth";

const fields = "church_name,abbreviation,location,primary_contact_name,primary_contact_phone,secondary_contact_name,secondary_contact_phone,contact_email,website_url,motto_en,motto_sw,vision_en,vision_sw,mission_en,mission_sw,identity_en,identity_sw,default_locale,updated_at";
export async function getChurchSettings() {
 const result=await databasePool.query("SELECT "+fields+" FROM app.church_settings WHERE id=1");
 return result.rows[0]??null;
}
export async function updateChurchSettings(values:Record<string,unknown>,actor:string) {
 const client=await databasePool.connect();
 try {
  await client.query("BEGIN");
  const result=await client.query(
   "UPDATE app.church_settings SET church_name=$1,abbreviation=$2,location=$3,primary_contact_name=$4,primary_contact_phone=$5,secondary_contact_name=$6,secondary_contact_phone=$7,contact_email=$8,website_url=$9,motto_en=$10,motto_sw=$11,vision_en=$12,vision_sw=$13,mission_en=$14,mission_sw=$15,identity_en=$16,identity_sw=$17,default_locale=$18,updated_by=$19 WHERE id=1 RETURNING "+fields,
   [values.church_name,values.abbreviation,values.location,values.primary_contact_name||null,values.primary_contact_phone||null,values.secondary_contact_name||null,values.secondary_contact_phone||null,values.contact_email||null,values.website_url||null,values.motto_en,values.motto_sw,values.vision_en,values.vision_sw,values.mission_en,values.mission_sw,values.identity_en,values.identity_sw,values.default_locale,actor],
  );
  if(!result.rows[0])throw new Error("Church settings have not been initialized.");
  await client.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'church_settings.updated','church_settings','1',$2::jsonb)",[actor,JSON.stringify({fields:Object.keys(values)})]);
  await client.query("COMMIT");
  return result.rows[0];
 } catch(error){await client.query("ROLLBACK").catch(()=>undefined);throw error;}
 finally{client.release();}
}