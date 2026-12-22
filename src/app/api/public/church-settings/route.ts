import { NextResponse } from "next/server";
import { getChurchSettings } from "@/modules/church-profile/infrastructure/repository";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(){
 try{
  const settings=await getChurchSettings();
  if(!settings)return NextResponse.json({error:"Not configured."},{status:503});
  return NextResponse.json({settings:{
   church_name:settings.church_name,abbreviation:settings.abbreviation,location:settings.location,
   primary_contact_name:settings.primary_contact_name,primary_contact_phone:settings.primary_contact_phone,
   secondary_contact_name:settings.secondary_contact_name,secondary_contact_phone:settings.secondary_contact_phone,
   contact_email:settings.contact_email,website_url:settings.website_url,motto_en:settings.motto_en,motto_sw:settings.motto_sw,vision_en:settings.vision_en,vision_sw:settings.vision_sw,mission_en:settings.mission_en,mission_sw:settings.mission_sw,identity_en:settings.identity_en,identity_sw:settings.identity_sw,
   description_en:settings.description_en,description_sw:settings.description_sw,address_line:settings.address_line,whatsapp_phone:settings.whatsapp_phone,
   facebook_url:settings.facebook_url,instagram_url:settings.instagram_url,youtube_url:settings.youtube_url,
   service_schedule_en:settings.service_schedule_en,service_schedule_sw:settings.service_schedule_sw,
   logo_url:settings.logo_url,favicon_url:settings.favicon_url,
   default_locale:settings.default_locale
  }},{headers:{"Cache-Control":"public, max-age=60, stale-while-revalidate=300"}});
 }catch{return NextResponse.json({error:"Settings unavailable."},{status:503});}
}
