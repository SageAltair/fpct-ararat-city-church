import {NextRequest,NextResponse} from "next/server";import {headers} from "next/headers";import {auth} from "@/lib/auth";import {hasPermission} from "@/lib/auth/guards";import {createEvent,listEvents} from "@/modules/events/infrastructure/repository";
export const runtime="nodejs";const types=["service","conference","fellowship","training","outreach","youth","children","general"];
const validEventPayload=(b:Record<string,unknown>,statuses:string[])=>{
 if(!b||typeof b!=="object"||Array.isArray(b))return false;
 if(typeof b.title!=="string"||b.title.trim().length<2||b.title.length>180||typeof b.startsAt!=="string"||!Number.isFinite(Date.parse(b.startsAt))||typeof b.eventType!=="string"||!types.includes(b.eventType)||!statuses.includes(String(b.status)))return false;
 if(b.endsAt!==undefined&&b.endsAt!==null&&b.endsAt!==""&&(typeof b.endsAt!=="string"||!Number.isFinite(Date.parse(b.endsAt))||Date.parse(b.endsAt)<=Date.parse(b.startsAt)))return false;
 if(b.capacity!==undefined&&b.capacity!==null&&b.capacity!==""&&(!Number.isInteger(Number(b.capacity))||Number(b.capacity)<1||Number(b.capacity)>100000))return false;
 if(b.registrationRequired!==undefined&&typeof b.registrationRequired!=="boolean")return false;
 if(b.location!==undefined&&b.location!==null&&(typeof b.location!=="string"||b.location.length>250))return false;
 if(b.description!==undefined&&b.description!==null&&(typeof b.description!=="string"||b.description.length>10000))return false;
 return true;
};
export async function GET(){const s=await auth.api.getSession({headers:await headers()});if(!s)return NextResponse.json({error:"Authentication required."},{status:401});if(!(await hasPermission(s.user.id,"events",["read"])))return NextResponse.json({error:"Forbidden."},{status:403});return NextResponse.json({events:await listEvents()});}
export async function POST(req:NextRequest){const s=await auth.api.getSession({headers:await headers()});if(!s)return NextResponse.json({error:"Authentication required."},{status:401});if(!(await hasPermission(s.user.id,"events",["create"])))return NextResponse.json({error:"Forbidden."},{status:403});let b:Record<string,unknown>;try{b=await req.json()}catch{return NextResponse.json({error:"Invalid JSON."},{status:400})}if(!validEventPayload(b,["draft","published"]))return NextResponse.json({error:"Provide a valid title, event type, start date and status."},{status:422});try{return NextResponse.json({event:await createEvent(b,s.user.id)},{status:201})}catch{return NextResponse.json({error:"Event could not be saved."},{status:503})}}
