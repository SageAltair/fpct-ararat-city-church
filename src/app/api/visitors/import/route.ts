import { NextRequest,NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth,databasePool } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/guards";
import { validateVisitorInput } from "@/modules/visitors/application/types";
export const runtime="nodejs";
function readBoolean(value:unknown,fallback:boolean):{value:boolean;valid:boolean}{
 if(value===undefined||value===null||value==="")return {value:fallback,valid:true};
 if(value===true||value===false)return {value,valid:true};
 const normalized=typeof value==="string"?value.trim().toLowerCase():"";
 if(["true","yes","1"].includes(normalized))return {value:true,valid:true};
 if(["false","no","0"].includes(normalized))return {value:false,valid:true};
 return {value:fallback,valid:false};
}
export async function POST(req:NextRequest){
 const session=await auth.api.getSession({headers:await headers()});
 if(!session)return NextResponse.json({error:"Authentication required."},{status:401});
 if(!(await hasPermission(session.user.id,"visitors",["create"])))return NextResponse.json({error:"Forbidden."},{status:403});
 let body:Record<string,unknown>;
 try{const value:unknown=await req.json();if(!value||typeof value!=="object"||Array.isArray(value))return NextResponse.json({error:"Invalid import payload."},{status:400});body=value as Record<string,unknown>}
 catch{return NextResponse.json({error:"Invalid JSON."},{status:400})}
 if(!Array.isArray(body.rows)||body.rows.length<1||body.rows.length>500||typeof body.commit!=="boolean")return NextResponse.json({error:"Import 1 to 500 rows."},{status:422});
 const errors:{row:number;message:string}[]=[],valid:{value:Record<string,unknown>;row:number}[]=[],emails=new Map<string,number>();
 body.rows.forEach((raw,index)=>{
  const row=index+2,x=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw as Record<string,unknown>:{};
  const consent=readBoolean(x.consentToContact,false),firstVisit=readBoolean(x.firstVisit,true);
  const issues:string[]=[];
  if(!consent.valid)issues.push("consent_to_contact must be true or false.");
  if(!firstVisit.valid)issues.push("first_visit must be true or false.");
  const result=validateVisitorInput({...x,consentToContact:consent.value,firstVisit:firstVisit.value});
  if(!result.value){errors.push({row,message:[...issues,...result.errors].join(" ")});return}
  if(issues.length){errors.push({row,message:issues.join(" ")});return}
  const value=result.value as unknown as Record<string,unknown>;
  if(value.email){
   const email=String(value.email).toLowerCase(),previous=emails.get(email);
   if(previous){errors.push({row,message:"Email duplicates row "+previous+"."});return}
   emails.set(email,row);
  }
  valid.push({value,row});
 });
 if(emails.size){
  const existing=await databasePool.query<{email:string}>("SELECT lower(email) AS email FROM app.visitors WHERE archived_at IS NULL AND lower(email)=ANY($1::text[])",[[...emails.keys()]]);
  for(const item of existing.rows){const row=emails.get(item.email);if(row)errors.push({row,message:"An active visitor already uses this email."})}
 }
 if(errors.length)return NextResponse.json({validRows:Math.max(0,body.rows.length-new Set(errors.map(x=>x.row)).size),invalidRows:new Set(errors.map(x=>x.row)).size,errors,committed:false},{status:422});
 if(!body.commit)return NextResponse.json({validRows:valid.length,invalidRows:0,errors:[],committed:false});
 const client=await databasePool.connect();
 try{
  await client.query("BEGIN");
  for(const item of valid){
   const v=item.value;
   await client.query("INSERT INTO app.visitors(first_name,last_name,phone_number,email,visit_date,first_visit,source,preferred_locale,consent_to_contact,notes,created_by,updated_by) VALUES($1,$2,$3,$4,COALESCE($5::date,CURRENT_DATE),$6,$7,$8,$9,$10,$11,$11)",
    [v.firstName,v.lastName,v.phoneNumber??null,v.email??null,v.visitDate??null,v.firstVisit,v.source,v.preferredLocale,v.consentToContact===true,v.notes??null,session.user.id]);
  }
  await client.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'visitor.bulk_imported','visitor',NULL,$2::jsonb)",[session.user.id,JSON.stringify({count:valid.length,source:"csv",contact_consent_default:false})]);
  await client.query("COMMIT");
  return NextResponse.json({validRows:valid.length,invalidRows:0,errors:[],committed:true});
 }catch(error){
  await client.query("ROLLBACK").catch(()=>undefined);
  if((error as {code?:string}).code==="23505")return NextResponse.json({error:"A duplicate visitor was created after preview. Refresh and validate again. No rows were imported.",committed:false},{status:409});
  console.error("Visitor CSV import failed",error);
  return NextResponse.json({error:"Import failed. No records were saved.",committed:false},{status:503});
 }finally{client.release()}
}
