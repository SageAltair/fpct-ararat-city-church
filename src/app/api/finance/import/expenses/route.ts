import { NextRequest,NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth,databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { bulkImportExpenses,type ExpenseImportRow } from "@/modules/finance/infrastructure/repository";
export const runtime="nodejs";
const methods=["cash","bank_transfer","mobile_money","cheque","other"];
const dateOk=(v:unknown)=>{if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v};
export async function POST(req:NextRequest){
 const s=await auth.api.getSession({headers:await headers()});if(!s)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(s.user.id,"expenses",["create"])))return NextResponse.json({error:"Forbidden."},{status:403});
 let b:Record<string,unknown>;try{const v:unknown=await req.json();if(!v||typeof v!=="object"||Array.isArray(v))return NextResponse.json({error:"Invalid import."},{status:400});b=v as Record<string,unknown>}catch{return NextResponse.json({error:"Invalid JSON."},{status:400})}
 if(!Array.isArray(b.rows)||b.rows.length<1||b.rows.length>500||typeof b.commit!=="boolean")return NextResponse.json({error:"Import 1 to 500 rows."},{status:422});
 const errors:{row:number;message:string}[]=[],valid:ExpenseImportRow[]=[],validSourceRows:number[]=[],refs=new Map<string,number>();
 b.rows.forEach((raw,index)=>{
  const x=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw as Record<string,unknown>:{};
  const amount=String(x.amount??""),reference=typeof x.reference==="string"?x.reference.trim():"",row=index+2,problems:string[]=[];
  if(typeof x.categoryCode!=="string"||!/^[A-Z0-9_]{2,32}$/.test(x.categoryCode))problems.push("Use a valid category_code.");
  if(typeof x.title!=="string"||x.title.trim().length<3||x.title.length>180)problems.push("title must contain 3 to 180 characters.");
  if(!/^\d{1,12}(\.\d{1,2})?$/.test(amount)||!Number.isFinite(Number(amount))||Number(amount)<=0)problems.push("Amount must be greater than zero with up to two decimals.");
  if(!dateOk(x.incurredOn))problems.push("incurred_on must be a real YYYY-MM-DD date.");
  if(x.paymentMethod!=null&&x.paymentMethod!==""&&!methods.includes(String(x.paymentMethod)))problems.push("Unsupported payment_method.");
  if(!reference||reference.length>120)problems.push("external_reference is required and must be at most 120 characters.");
  if(x.vendorName!=null&&(typeof x.vendorName!=="string"||x.vendorName.length>160))problems.push("vendor_name is too long.");
  if(x.description!=null&&(typeof x.description!=="string"||x.description.length>2000))problems.push("description is too long.");
  if(reference){const prior=refs.get(reference);if(prior)problems.push("external_reference duplicates row "+prior+".");else refs.set(reference,row)}
  if(problems.length)errors.push({row,message:problems.join(" ")});
  else {valid.push({categoryCode:String(x.categoryCode),title:String(x.title).trim(),vendorName:typeof x.vendorName==="string"?x.vendorName.trim()||null:null,amount,incurredOn:String(x.incurredOn),paymentMethod:methods.includes(String(x.paymentMethod))?x.paymentMethod as ExpenseImportRow["paymentMethod"]:null,reference,description:typeof x.description==="string"?x.description.trim()||null:null});validSourceRows.push(row)}
 });
 if(refs.size){const existing=await databasePool.query<{receipt_reference:string}>("SELECT receipt_reference FROM app.expenses WHERE receipt_reference=ANY($1::text[])",[[...refs.keys()]]);for(const x of existing.rows){const row=refs.get(x.receipt_reference);if(row)errors.push({row,message:"This external_reference already exists in the expenses ledger."})}}
 const codes=[...new Set(valid.map(x=>x.categoryCode))];if(codes.length){const found=await databasePool.query<{category_code:string}>("SELECT category_code FROM app.expense_categories WHERE is_active=true AND category_code=ANY($1::text[])",[codes]);const active=new Set(found.rows.map(x=>x.category_code));valid.forEach((x,i)=>{if(!active.has(x.categoryCode))errors.push({row:validSourceRows[i],message:"Unknown or inactive category_code: "+x.categoryCode})})}
 if(errors.length)return NextResponse.json({validRows:Math.max(0,b.rows.length-new Set(errors.map(x=>x.row)).size),invalidRows:new Set(errors.map(x=>x.row)).size,errors,committed:false},{status:422});
 if(!b.commit)return NextResponse.json({validRows:valid.length,invalidRows:0,errors:[],committed:false});
 try{const result=await bulkImportExpenses(valid,s.user.id);return NextResponse.json({validRows:result.count,invalidRows:0,errors:[],committed:true})}
 catch(e){const code=(e as {code?:string}).code;if(code==="FINANCE_IMPORT_CATEGORY_NOT_FOUND"||code==="FINANCE_IMPORT_DUPLICATE_REFERENCE"||code==="23505")return NextResponse.json({error:"A category or external reference changed after preview. Refresh and validate again. No rows were imported.",committed:false},{status:409});console.error("Expense import failed",e);return NextResponse.json({error:"Expense import failed. No rows were committed."},{status:503})}
}
