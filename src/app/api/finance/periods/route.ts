import {NextRequest,NextResponse} from "next/server";
import {headers} from "next/headers";
import {auth} from "@/lib/auth";
import {hasPermission} from "@/lib/auth/guards";
import {getCashPeriod,prepareCashPeriod} from "@/modules/finance/infrastructure/repository";
export const runtime="nodejs";
const validMonth=(v:string)=>/^\d{4}-(0[1-9]|1[0-2])$/.test(v)&&Number(v.slice(0,4))>=2000;
export async function GET(req:NextRequest){
 const s=await auth.api.getSession({headers:await headers()});
 if(!s)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(s.user.id,"finance_controls",["read"])))return NextResponse.json({error:"Forbidden."},{status:403});
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Dar_es_Salaam",year:"numeric",month:"2-digit"}).formatToParts(new Date());
 const localMonth=`${parts.find(part=>part.type==="year")?.value}-${parts.find(part=>part.type==="month")?.value}`;
 const month=req.nextUrl.searchParams.get("month")||localMonth;
 if(!validMonth(month))return NextResponse.json({error:"A valid YYYY-MM month is required."},{status:422});
 const data=await getCashPeriod(month+"-01");
 return NextResponse.json(data,{headers:{"cache-control":"private, no-store"}});
}
export async function POST(req:NextRequest){
 const s=await auth.api.getSession({headers:await headers()});
 if(!s)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(s.user.id,"finance_controls",["prepare"])))return NextResponse.json({error:"Forbidden."},{status:403});
 let b:Record<string,unknown>;try{const parsed:unknown=await req.json();if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))return NextResponse.json({error:"A JSON object is required."},{status:400});b=parsed as Record<string,unknown>}catch{return NextResponse.json({error:"Invalid JSON."},{status:400})}
 const month=String(b.month??""),counted=String(b.countedCash??""),opening=b.openingCash===undefined?undefined:String(b.openingCash),notes=b.notes===undefined?"":b.notes;
 if(!validMonth(month)||!/^(0|[1-9]\d{0,11})(\.\d{1,2})?$/.test(counted)||Number(counted)>999999999999||opening!==undefined&&(!/^(0|[1-9]\d{0,11})(\.\d{1,2})?$/.test(opening)||Number(opening)>999999999999)||typeof notes!=="string"||notes.length>1000)return NextResponse.json({error:"Check the month, cash balances and notes."},{status:422});
 try{return NextResponse.json({period:await prepareCashPeriod(month+"-01",counted,opening,notes.trim(),s.user.id)},{status:201})}
 catch(e){const code=e instanceof Error?e.message:"";const messages:Record<string,string>={FINANCE_PERIOD_CLOSED:"This financial period is already closed.",FINANCE_PERIOD_FUTURE:"A cash period cannot be prepared before its month begins.",PREVIOUS_PERIOD_NOT_CLOSED:"Close the previous month before preparing this period.",INITIAL_OPENING_CASH_REQUIRED:"Enter the opening cash balance for the first reconciliation.",FINANCE_VARIANCE_NOTE_REQUIRED:"Add a note of at least five characters to explain the cash variance."};return NextResponse.json({error:messages[code]||"Could not prepare the cash reconciliation."},{status:409})}
}
