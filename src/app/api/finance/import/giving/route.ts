import { NextRequest,NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth,databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { bulkImportGiving,type GivingImportRow } from "@/modules/finance/infrastructure/repository";
export const runtime="nodejs";
const methods=["cash","bank_transfer","mobile_money","cheque","other"];
const dateOk=(v:unknown)=>{if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v};
export async function POST(req:NextRequest){
 const s=await auth.api.getSession({headers:await headers()});if(!s)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(s.user.id,"giving",["record"])))return NextResponse.json({error:"Forbidden."},{status:403});
 let b:Record<string,unknown>;try{const v:unknown=await req.json();if(!v||typeof v!=="object"||Array.isArray(v))return NextResponse.json({error:"Invalid import."},{status:400});b=v as Record<string,unknown>}catch{return NextResponse.json({error:"Invalid JSON."},{status:400})}
 if(!Array.isArray(b.rows)||b.rows.length<1||b.rows.length>500||typeof b.commit!=="boolean")return NextResponse.json({error:"Import 1 to 500 rows."},{status:422});
 const errors:{row:number;message:string}[]=[],valid:GivingImportRow[]=[],validSourceRows:number[]=[],refs=new Map<string,number>();
 b.rows.forEach((raw,index)=>{
  const x=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw as Record<string,unknown>:{};
  const amount=String(x.amount??"");
  const reference=typeof x.reference==="string"?x.reference.trim():"";
  const row=index+2;
  const problems:string[]=[];
  if(typeof x.fundCode!=="string"||!/^[A-Z0-9_]{2,32}$/.test(x.fundCode))problems.push("Use a valid fund_code.");
  if(!/^\d{1,12}(\.\d{1,2})?$/.test(amount)||!Number.isFinite(Number(amount))||Number(amount)<=0)problems.push("Amount must be greater than zero with up to two decimals.");
  if(!methods.includes(String(x.paymentMethod)))problems.push("Unsupported payment_method.");
  if(!dateOk(x.receivedOn))problems.push("received_on must be a real YYYY-MM-DD date.");
  if(!reference||reference.length>120)problems.push("external_reference is required and must be at most 120 characters.");
  if(x.donorName!=null&&(typeof x.donorName!=="string"||x.donorName.length>160))problems.push("donor_name is too long.");
  if(x.notes!=null&&(typeof x.notes!=="string"||x.notes.length>1000))problems.push("notes is too long.");
  if(reference){const prior=refs.get(reference);if(prior)problems.push("external_reference duplicates row "+prior+".");else refs.set(reference,row)}
  if(problems.length)errors.push({row,message:problems.join(" ")});
  else {valid.push({fundCode:String(x.fundCode),donorName:typeof x.donorName==="string"?x.donorName.trim()||null:null,amount,paymentMethod:x.paymentMethod as GivingImportRow["paymentMethod"],receivedOn:String(x.receivedOn),reference,notes:typeof x.notes==="string"?x.notes.trim()||null:null});validSourceRows.push(row)}
 });
 if(refs.size){const existing=await databasePool.query<{payment_reference:string}>("SELECT payment_reference FROM app.giving_records WHERE payment_reference=ANY($1::text[])",[[...refs.keys()]]);for(const x of existing.rows){const row=refs.get(x.payment_reference);if(row)errors.push({row,message:"This external_reference already exists in the giving ledger."})}}
 const funds=[...new Set(valid.map(x=>x.fundCode))];if(funds.length){const found=await databasePool.query<{fund_code:string}>("SELECT fund_code FROM app.giving_funds WHERE is_active=true AND fund_code=ANY($1::text[])",[funds]);const active=new Set(found.rows.map(x=>x.fund_code));valid.forEach((x,i)=>{if(!active.has(x.fundCode))errors.push({row:validSourceRows[i],message:"Unknown or inactive fund_code: "+x.fundCode})})}
 if(errors.length)return NextResponse.json({validRows:Math.max(0,b.rows.length-new Set(errors.map(x=>x.row)).size),invalidRows:new Set(errors.map(x=>x.row)).size,errors,committed:false},{status:422});
 if(!b.commit)return NextResponse.json({validRows:valid.length,invalidRows:0,errors:[],committed:false});
 try{const result=await bulkImportGiving(valid,s.user.id);return NextResponse.json({validRows:result.count,invalidRows:0,errors:[],committed:true})}
 catch(e){const code=(e as {code?:string}).code;if(code==="FINANCE_PERIOD_CLOSED")return NextResponse.json({error:"A cash transaction belongs to a closed finance period. No rows were imported.",committed:false},{status:409});if(code==="FINANCE_IMPORT_FUND_NOT_FOUND"||code==="FINANCE_IMPORT_DUPLICATE_REFERENCE"||code==="23505")return NextResponse.json({error:"A fund or external reference changed after preview. Refresh and validate again. No rows were imported.",committed:false},{status:409});console.error("Giving import failed",e);return NextResponse.json({error:"Giving import failed. No rows were committed."},{status:503})}
}
