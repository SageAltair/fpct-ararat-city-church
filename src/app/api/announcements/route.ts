import {NextRequest,NextResponse} from "next/server";
import {headers} from "next/headers";
import {auth} from "@/lib/auth";
import {hasPermission} from "@/lib/auth/guards";
import {listAnnouncements} from "@/modules/communication/infrastructure/repository";import {listMemberAnnouncements} from "@/modules/communication/infrastructure/announcement-targeting";
import {createTargetedAnnouncement} from "@/modules/communication/infrastructure/announcement-targeting";
export const runtime="nodejs";
export async function GET(){
 const s=await auth.api.getSession({headers:await headers()});
 if(!s)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(s.user.id,"announcements",["read"])))return NextResponse.json({error:"Forbidden."},{status:403});
 const canManage=await hasPermission(s.user.id,"announcements",["create"]); return NextResponse.json({announcements:canManage?await listAnnouncements(true):await listMemberAnnouncements(s.user.id)},{headers:{"Cache-Control":"private, no-store"}});
}
export async function POST(req:NextRequest){
 const s=await auth.api.getSession({headers:await headers()});
 if(!s)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(s.user.id,"announcements",["create"])))return NextResponse.json({error:"Forbidden."},{status:403});
 let v:Record<string,unknown>;
 try{v=await req.json() as Record<string,unknown>}catch{return NextResponse.json({error:"Invalid JSON."},{status:400})}
 if(typeof v.title!=="string"||v.title.trim().length<3||typeof v.body!=="string"||v.body.trim().length<5||typeof v.status!=="string"||!["draft","published"].includes(v.status))return NextResponse.json({error:"Provide a title, body and valid status."},{status:422});
 if(v.status==="published"&&!(await hasPermission(s.user.id,"announcements",["publish"])))return NextResponse.json({error:"Publishing permission required."},{status:403});
 if(v.targetMode!==undefined&&!["all_members","selected_ministries"].includes(String(v.targetMode)))return NextResponse.json({error:"Invalid announcement audience."},{status:422});
 if(v.notificationCategory!==undefined&&!["announcement","general"].includes(String(v.notificationCategory)))return NextResponse.json({error:"Invalid notification category."},{status:422});
 if(v.targetMode==="selected_ministries"&&(!Array.isArray(v.ministryIds)||v.ministryIds.some(x=>typeof x!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x))))return NextResponse.json({error:"Select at least one active ministry."},{status:422});
 try{
  const announcement=await createTargetedAnnouncement(v,s.user.id);
  return NextResponse.json({announcement},{status:201});
 }catch(error){
  if(error instanceof Error&&error.message==="MINISTRY_TARGET_REQUIRED")return NextResponse.json({error:"Select at least one active ministry."},{status:422});
  if(error instanceof Error&&error.message==="MINISTRY_TARGET_INVALID")return NextResponse.json({error:"One or more selected ministries are no longer active. Refresh and try again."},{status:422});
  throw error;
 }
}
