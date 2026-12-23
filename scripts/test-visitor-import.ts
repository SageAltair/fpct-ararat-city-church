import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import dotenv from "dotenv";
import {Pool} from "pg";
import {parseCsv} from "../src/lib/csv-parser";
import {validateVisitorInput} from "../src/modules/visitors/application/types";

async function main(){
 const template=readFileSync(resolve(process.cwd(),"public/templates/visitors-import-template.csv"),"utf8").replace(/^\\uFEFF/,"");
 const fixture=readFileSync(resolve(process.cwd(),"test-data/fpct-comprehensive/visitors/visitors.csv"),"utf8").replace(/^\\uFEFF/,"");
 const parsed=parseCsv(fixture);
 assert.equal(parsed.length,121,"Visitor fixture must contain a header and 120 rows");
 const headers=parsed[0].map(x=>x.trim());
 assert.deepEqual(headers,["first_name","last_name","phone_number","email","visit_date","first_visit","source","preferred_locale","consent_to_contact","notes"]);
 assert.deepEqual(parseCsv(template),[headers],"Downloadable visitor template headers must match the fixture");
 const rows=parsed.slice(1).map((line,index)=>{
  assert.equal(line.length,headers.length,"CSV row "+(index+2)+" has a column-count mismatch");
  const raw:Record<string,string>={};headers.forEach((key,i)=>raw[key]=line[i].trim());
  const mapped={firstName:raw.first_name,lastName:raw.last_name,phoneNumber:raw.phone_number,email:raw.email,visitDate:raw.visit_date,firstVisit:raw.first_visit.toLowerCase()==="true",source:raw.source,preferredLocale:raw.preferred_locale,consentToContact:raw.consent_to_contact.toLowerCase()==="true",notes:raw.notes};
  const result=validateVisitorInput(mapped);
  assert.ok(result.value,"Visitor fixture row "+(index+2)+" invalid: "+result.errors.join("; "));
  return result.value!;
 });
 assert.equal(rows.length,120);
 assert.equal(new Set(rows.map(x=>x.email)).size,120,"Fixture emails must be unique");
 assert.equal(rows.filter(x=>x.consentToContact).length,60,"Expected exactly 60 explicit contact consents");
 assert.equal(rows.filter(x=>!x.consentToContact).length,60,"Expected exactly 60 non-consented visitors");
 assert.throws(()=>parseCsv('first_name,last_name\n"Grace,Mlay\n'),/Unclosed quoted field/);
 assert.throws(()=>parseCsv('first_name,last_name\nGrace,"Mlay"x\n'),/Unexpected character after a closing quote/);
 assert.equal(validateVisitorInput({firstName:"Test",lastName:"Visitor",phoneNumber:"+255 700 000 001",visitDate:"2026-02-30"}).value,undefined,"Invalid calendar dates must be rejected");
 assert.equal(validateVisitorInput({firstName:"Test",lastName:"Visitor",phoneNumber:"+255 700 000 001",preferredLocale:"fr"}).value,undefined,"Unsupported locales must be rejected");
 assert.equal(validateVisitorInput({firstName:"Test",lastName:"Visitor",phoneNumber:"+255 700 000 001"}).value?.consentToContact,false,"Contact consent must default to false");

 const route=readFileSync(resolve(process.cwd(),"src/app/api/visitors/import/route.ts"),"utf8");
 const page=readFileSync(resolve(process.cwd(),"src/app/admin/visitors/import/page.tsx"),"utf8");
 const component=readFileSync(resolve(process.cwd(),"src/app/admin/DomainCsvImport.tsx"),"utf8");
 assert.ok(route.includes("auth.api.getSession"));
 assert.ok(route.includes('hasPermission(session.user.id,"visitors",["create"])'));
 assert.ok(route.includes("body.rows.length>500"));
 assert.ok(route.includes("lower(email)=ANY"));
 assert.ok(route.includes("archived_at IS NULL"));
 assert.ok(route.includes("BEGIN")&&route.includes("ROLLBACK")&&route.includes("COMMIT"));
 assert.ok(route.includes("contact_consent_default:false"));
 assert.ok(page.includes('DomainCsvImport endpoint="/api/visitors/import"'));
 assert.ok(component.includes('consent_to_contact: "consentToContact"'));
 assert.ok(component.includes("Validate file"));
 assert.ok(component.includes("Confirm and import"));

 dotenv.config({path:".env.local",quiet:true});
 const raw=process.env.DATABASE_URL;assert.ok(raw,"DATABASE_URL missing from .env.local");
 const url=new URL(raw);
 assert.ok(["127.0.0.1","localhost","::1"].includes(url.hostname),"Refusing non-local DB: "+url.hostname);
 assert.match(url.pathname,/local/i,"Refusing database not marked local");
 const pool=new Pool({connectionString:raw,ssl:false,max:1});
 try{
  const db=await pool.query<{total:string;unique_emails:string;active_matches:string;consent_yes:string;consent_no:string}>(`SELECT count(*)::text total,count(DISTINCT lower(email))::text unique_emails,count(*) FILTER(WHERE archived_at IS NULL)::text active_matches,count(*) FILTER(WHERE consent_to_contact)::text consent_yes,count(*) FILTER(WHERE NOT consent_to_contact)::text consent_no FROM app.visitors WHERE lower(email)=ANY($1::text[])`,[rows.map(x=>String(x.email).toLowerCase())]);
  assert.equal(Number(db.rows[0].total),120,"Expected the 120 fixture visitor rows to exist already");
  assert.equal(Number(db.rows[0].unique_emails),120,"Existing fixture emails must be unique");
  assert.equal(Number(db.rows[0].active_matches),120,"All fixture emails must be active duplicates, preventing accidental re-import");
  console.log("PASS: 120 visitor fixture rows parse and validate; 60/60 contact consent; malformed CSV and invalid values rejected; auth/permission/atomic import contract; local DB confirms all 120 emails already exist and will be rejected as duplicates.");
 }finally{await pool.end()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
