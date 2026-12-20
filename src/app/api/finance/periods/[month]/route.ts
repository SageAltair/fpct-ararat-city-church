import {NextResponse} from "next/server";
import {headers} from "next/headers";
import {auth} from "@/lib/auth";
import {hasPermission} from "@/lib/auth/guards";
import {closeCashPeriod} from "@/modules/finance/infrastructure/repository";
export const runtime="nodejs";
export async function PATCH(_req:Request,{params}:{params:Promise<{month:string}>}){
 const s=await auth.api.getSession({headers:await headers()});
 if(!s)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(s.user.id,"finance_controls",["close"])))return NextResponse.json({error:"Forbidden."},{status:403});
 const {month}=await params;
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||Number(month.slice(0,4))<2000)return NextResponse.json({error:"Invalid financial period."},{status:422});
 try{
  const result=await closeCashPeriod(month+"-01",s.user.id);
  if(result.refreshed)return NextResponse.json({result,error:"The cash ledger changed after preparation. Review the refreshed figures and submit the close again."},{status:409});
  return NextResponse.json({result});
 }catch(e){const code=e instanceof Error?e.message:"";const messages:Record<string,string>={FINANCE_PERIOD_NOT_PREPARED:"Prepare the cash reconciliation before closing.",FINANCE_PERIOD_NOT_COMPLETE:"A cash period can only be closed after its month has ended.",FINANCE_PERIOD_FUTURE:"A cash period can only be closed after its month has ended.",FINANCE_REVIEWER_MUST_DIFFER:"A different authorized person must review and close this period.",FINANCE_VARIANCE_NOTE_REQUIRED:"Add a note of at least five characters explaining the cash variance before closing.",PREVIOUS_PERIOD_NOT_CLOSED:"Close the previous month before closing this period."};return NextResponse.json({error:messages[code]||"Could not close this financial period."},{status:409})}
}
