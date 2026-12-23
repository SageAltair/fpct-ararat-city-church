import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import dotenv from "dotenv";
import {Pool} from "pg";

async function main(){
 dotenv.config({path:".env.local",quiet:true});
 const raw=process.env.DATABASE_URL;
 assert.ok(raw,"DATABASE_URL missing from .env.local");
 const url=new URL(raw);
 assert.ok(["127.0.0.1","localhost","::1"].includes(url.hostname),"Refusing non-local database host: "+url.hostname);
 assert.match(url.pathname,/local/i,"Refusing database not clearly marked local: "+url.pathname);
 const pool=new Pool({connectionString:raw,ssl:false,max:1});
 const c=await pool.connect();
 const tag=randomUUID().replace(/-/g,"").slice(0,16);
 const ministryName="__CSV_IMPORT_TEST_"+tag;
 const memberNumbers=["ZZCSV"+tag+"A","ZZCSV"+tag+"B"];
 const emails=["csv-test-"+tag+"a@example.invalid","csv-test-"+tag+"b@example.invalid"];
 let ministryId:string|undefined;
 const memberIds:string[]=[];
 try{
  await c.query("BEGIN");
  const tables=await c.query("SELECT to_regclass('app.ministries') ministries,to_regclass('app.ministry_assignments') assignments,to_regclass('app.members') members,to_regclass('app.audit_log') audit");
  assert.ok(tables.rows[0].ministries&&tables.rows[0].assignments&&tables.rows[0].members&&tables.rows[0].audit,"Required local ministry tables/migrations are missing");
  const actor=await c.query<{id:string}>(`SELECT id FROM public."user" WHERE role IN ('super_admin','church_admin') ORDER BY CASE role WHEN 'super_admin' THEN 0 ELSE 1 END LIMIT 1`);
  assert.equal(actor.rowCount,1,"No local administrative actor exists to exercise assigned_by and audit foreign keys");
  const ministry=await c.query<{id:string}>(`INSERT INTO app.ministries(name,ministry_type,status,created_by) VALUES($1,'general','active',$2) RETURNING id`,[ministryName,actor.rows[0].id]);
  ministryId=ministry.rows[0].id;
  for(let i=0;i<2;i++){
   const m=await c.query<{id:string}>(`INSERT INTO app.members(member_number,first_name,last_name,email,membership_status,created_by) VALUES($1,$2,'ImportTest',$3,'active',$4) RETURNING id`,[memberNumbers[i],"CSV"+i,emails[i],actor.rows[0].id]);
   memberIds.push(m.rows[0].id);
  }
  const lookup=await c.query<{id:string;member_number:string;email:string|null}>(`SELECT id,member_number,lower(email) email FROM app.members WHERE deleted_at IS NULL AND membership_status='active' AND (lower(member_number)=ANY($1::text[]) OR lower(email)=ANY($2::text[]))`,[[memberNumbers[0].toLowerCase()],[emails[1]]]);
  assert.equal(lookup.rowCount,2,"Member number and email resolution did not find the expected active members");
  assert.deepEqual(new Set(lookup.rows.map(x=>x.id)),new Set(memberIds));
  await c.query(`INSERT INTO app.ministry_assignments(ministry_id,member_id,assignment_role,start_date,notes,assigned_by) VALUES($1,$2,'leader','2026-01-01','synthetic CSV import test',$3),($1,$4,'member',CURRENT_DATE,'synthetic CSV import test',$3)`,[ministryId,memberIds[0],actor.rows[0].id,memberIds[1]]);
  const assignments=await c.query<{assignment_role:string;member_id:string}>(`SELECT assignment_role,member_id FROM app.ministry_assignments WHERE ministry_id=$1 AND status='active' ORDER BY assignment_role`,[ministryId]);
  assert.equal(assignments.rowCount,2);
  assert.equal(assignments.rows.filter(x=>x.assignment_role==="leader").length,1);
  await c.query(`INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'ministry.assignments_imported','ministry',$2,$3::jsonb)`,[actor.rows[0].id,ministryId,JSON.stringify({count:2,source:"csv",role_counts:{leader:1,member:1}})]);
  const audit=await c.query<{metadata:{count:number;source:string}}>(`SELECT metadata FROM app.audit_log WHERE resource='ministry' AND resource_id=$1 AND action='ministry.assignments_imported'`,[ministryId]);
  assert.equal(audit.rowCount,1);
  assert.equal(audit.rows[0].metadata.count,2);
  assert.equal(audit.rows[0].metadata.source,"csv");
  await c.query("SAVEPOINT duplicate_leader");
  let uniqueRejected=false;
  try{await c.query(`INSERT INTO app.ministry_assignments(ministry_id,member_id,assignment_role,assigned_by) VALUES($1,$2,'leader',$3)`,[ministryId,memberIds[1],actor.rows[0].id])}catch(e){uniqueRejected=(e as {code?:string}).code==="23505";await c.query("ROLLBACK TO SAVEPOINT duplicate_leader")}
  assert.ok(uniqueRejected,"Database did not reject a second active ministry leader");
  await c.query("ROLLBACK");
  const cleanup=await c.query<{count:string}>(`SELECT (SELECT count(*) FROM app.ministries WHERE name=$1)+(SELECT count(*) FROM app.members WHERE member_number=ANY($2::text[]))+(SELECT count(*) FROM app.audit_log WHERE resource_id=$3 AND action='ministry.assignments_imported') AS count`,[ministryName,memberNumbers,ministryId]);
  assert.equal(Number(cleanup.rows[0].count),0,"Synthetic test rows persisted after rollback");
  console.log("PASS: local PostgreSQL ministry CSV import transaction, member-number/email lookup, role assignment, audit row, unique-leader constraint and rollback cleanup.");
 }catch(e){await c.query("ROLLBACK").catch(()=>undefined);throw e}finally{c.release();await pool.end()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
