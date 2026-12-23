import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { getChurchSettings, updateChurchSettings } from "@/modules/church-profile/infrastructure/repository";

export const runtime="nodejs";
const textFields=["church_name","abbreviation","location","primary_contact_name","primary_contact_phone","secondary_contact_name","secondary_contact_phone","contact_email","website_url","motto_en","motto_sw","vision_en","vision_sw","mission_en","mission_sw","identity_en","identity_sw","description_en","description_sw","address_line","whatsapp_phone","facebook_url","instagram_url","youtube_url","service_schedule_en","service_schedule_sw","logo_url","favicon_url","timezone"] as const;
const allowedFields=new Set<string>([...textFields,"default_locale"]);
async function administrator(){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return {response:NextResponse.json({error:"Authentication required."},{status:401})};
 if(!(await hasPermission(session.user.id,"settings",["read"])))return {response:NextResponse.json({error:"Forbidden."},{status:403})};
 return {user:session.user};
}
export async function GET(){
 const access=await administrator();if("response" in access)return access.response;
 try{const settings=await getChurchSettings();return settings?NextResponse.json({settings}):NextResponse.json({error:"Church settings are not initialized."},{status:503});}
 catch{return NextResponse.json({error:"Church settings are unavailable."},{status:503});}
}
export async function PATCH(request:NextRequest){
 const access=await administrator();if("response" in access)return access.response;
 if(!(await hasPermission(access.user.id,"settings",["update"])))return NextResponse.json({error:"Forbidden."},{status:403});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid JSON."},{status:400})}
 if(!body||typeof body!=="object"||Array.isArray(body))return NextResponse.json({error:"Invalid settings."},{status:422});
 const values=body as Record<string,unknown>;
 if(Object.keys(values).some(key=>!allowedFields.has(key)))return NextResponse.json({error:"Unknown church setting."},{status:422});
 const nullableFields=["primary_contact_name","primary_contact_phone","secondary_contact_name","secondary_contact_phone","contact_email","website_url","address_line","whatsapp_phone","facebook_url","instagram_url","youtube_url","logo_url","favicon_url"];
 if(textFields.some(key=>values[key]===undefined||(values[key]!==null&&typeof values[key]!=="string")||(typeof values[key]==="string"&&(values[key] as string).length>5000)))return NextResponse.json({error:"All settings fields must be text under 5,000 characters."},{status:422});
 for(const key of nullableFields)if(values[key]===null)values[key]="";
 if(typeof values.church_name!=="string"||values.church_name.trim().length<3||typeof values.abbreviation!=="string"||values.abbreviation.trim().length<1||typeof values.location!=="string"||values.location.trim().length<2)return NextResponse.json({error:"Church name, abbreviation and location are required."},{status:422});
 if(values.default_locale!=="sw"&&values.default_locale!=="en")return NextResponse.json({error:"Default language must be Swahili or English."},{status:422});
 if(values.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(values.contact_email)))return NextResponse.json({error:"Contact email is invalid."},{status:422});
 const httpsFields=["website_url","facebook_url","instagram_url","youtube_url"];
 if(httpsFields.some(key=>{if(!values[key])return false;try{const url=new URL(String(values[key]));return url.protocol!=="https:"||!url.hostname||Boolean(url.username||url.password)}catch{return true}}))return NextResponse.json({error:"Website and social links must use a valid HTTPS address."},{status:422});
 const imagePath=/^\/api\/public\/media\/files\/[0-9a-f-]{36}\.(jpg|png|webp)$/i;
 if(["logo_url","favicon_url"].some(key=>values[key]&&!imagePath.test(String(values[key]))))return NextResponse.json({error:"Logo and favicon must reference an existing public JPG, PNG or WEBP media file."},{status:422});
 if(values.whatsapp_phone&& !/^\+?[0-9 ()-]{7,24}$/.test(String(values.whatsapp_phone)))return NextResponse.json({error:"WhatsApp number is invalid."},{status:422});
 if(values.timezone!=="Africa/Dar_es_Salaam")return NextResponse.json({error:"The church time zone must be Africa/Dar_es_Salaam."},{status:422});
 try{return NextResponse.json({settings:await updateChurchSettings(values,access.user.id)});}
 catch(error){if((error as {code?:string}).code==="CHURCH_BRAND_MEDIA_INVALID")return NextResponse.json({error:"Logo and favicon must reference an existing public JPG, PNG or WEBP media file."},{status:422});console.error("Church settings update failed",error);return NextResponse.json({error:"Church settings could not be saved."},{status:503});}
}
