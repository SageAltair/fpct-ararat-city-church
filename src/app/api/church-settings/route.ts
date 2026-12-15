import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { getChurchSettings, updateChurchSettings } from "@/modules/church-profile/infrastructure/repository";

export const runtime="nodejs";
const textFields=["church_name","abbreviation","location","primary_contact_name","primary_contact_phone","secondary_contact_name","secondary_contact_phone","contact_email","website_url","motto_en","motto_sw","vision_en","vision_sw","mission_en","mission_sw","identity_en","identity_sw"] as const;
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
 const nullableFields=["primary_contact_name","primary_contact_phone","secondary_contact_name","secondary_contact_phone","contact_email","website_url"];
 if(textFields.some(key=>values[key]===undefined||(values[key]!==null&&typeof values[key]!=="string")||(typeof values[key]==="string"&&(values[key] as string).length>5000)))return NextResponse.json({error:"All settings fields must be text under 5,000 characters."},{status:422});
 for(const key of nullableFields)if(values[key]===null)values[key]="";
 if(typeof values.church_name!=="string"||values.church_name.trim().length<3||typeof values.abbreviation!=="string"||values.abbreviation.trim().length<1||typeof values.location!=="string"||values.location.trim().length<2)return NextResponse.json({error:"Church name, abbreviation and location are required."},{status:422});
 if(values.default_locale!=="sw"&&values.default_locale!=="en")return NextResponse.json({error:"Default language must be Swahili or English."},{status:422});
 if(values.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(values.contact_email)))return NextResponse.json({error:"Contact email is invalid."},{status:422});
 if(values.website_url && !/^https:\/\/[^\s]+$/i.test(String(values.website_url)))return NextResponse.json({error:"Website must use HTTPS."},{status:422});
 try{return NextResponse.json({settings:await updateChurchSettings(values,access.user.id)});}
 catch(error){console.error("Church settings update failed",error);return NextResponse.json({error:"Church settings could not be saved."},{status:503});}
}