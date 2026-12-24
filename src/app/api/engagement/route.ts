import { NextRequest,NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { getEngagementAnalytics,recordEngagementEvent,type EngagementEventType } from "@/modules/website/infrastructure/engagement-analytics";
import { ANALYTICS_CONSENT_COOKIE, hasAnalyticsConsent } from "@/modules/website/application/analytics-consent";
export const runtime="nodejs";
const eventTypes=new Set<EngagementEventType>(["page_view","click","resource_view","download"]);
const validPath=(v:unknown,max:number)=>typeof v==="string"&&v.startsWith("/")&&v.length<=max&&!v.includes("?")&&!v.includes("#")&&!/[\r\n]/.test(v);
export async function POST(request:NextRequest){
 if(!hasAnalyticsConsent(request.cookies.get(ANALYTICS_CONSENT_COOKIE)?.value))return new NextResponse(null,{status:204,headers:{"Cache-Control":"no-store"}});
 let body:Record<string,unknown>;
 try{const value:unknown=await request.json();if(!value||typeof value!=="object"||Array.isArray(value))return NextResponse.json({error:"Invalid event."},{status:400});body=value as Record<string,unknown>}
 catch{return NextResponse.json({error:"Invalid event."},{status:400})}
 if(!eventTypes.has(body.eventType as EngagementEventType)||!validPath(body.pagePath,300)||
  body.targetPath!==null&&body.targetPath!==undefined&&!validPath(body.targetPath,500)||
  typeof body.visitorToken!=="string"||!/^[0-9a-f-]{36}$/i.test(body.visitorToken))
  return NextResponse.json({error:"Invalid event payload."},{status:422});
 try{await recordEngagementEvent({eventType:body.eventType as EngagementEventType,pagePath:body.pagePath as string,targetPath:typeof body.targetPath==="string"?body.targetPath:null,visitorToken:body.visitorToken})}
 catch{/* Analytics must never break public content. */}
 return new NextResponse(null,{status:204,headers:{"Cache-Control":"no-store"}});
}
export async function GET(request:NextRequest){
 const session=await auth.api.getSession({headers:await headers()});if(!session)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(session.user.id,"reports",["read"])))return NextResponse.json({error:"Forbidden."},{status:403});
 const days=Number(request.nextUrl.searchParams.get("days")??"30");if(![7,30,90].includes(days))return NextResponse.json({error:"Choose 7, 30 or 90 days."},{status:422});
 try{return NextResponse.json({analytics:await getEngagementAnalytics(days)},{headers:{"Cache-Control":"no-store"}})}
 catch{return NextResponse.json({error:"Analytics storage is not ready. Apply migration 0037 first."},{status:503})}
}
