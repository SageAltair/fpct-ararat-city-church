import { randomUUID } from "node:crypto";
import { databasePool } from "@/lib/auth";
import type { MemberInput, MemberRecord } from "../application/types";

const columns = "id, member_number, auth_user_id, first_name, middle_name, last_name, preferred_name, email, phone_number, alternate_phone, date_of_birth, gender, marital_status, address_line, ward, district, region, country, preferred_locale, membership_status, membership_date, baptism_status, baptism_date, ministry_interests, created_at, updated_at";
const privateColumns = columns + ", emergency_contact_name, emergency_contact_phone";

// PostgreSQL's date type is parsed by node-postgres as a JavaScript Date.
// Convert date-only fields to stable YYYY-MM-DD strings before they reach
// Server Components or client form controls.
function dateOnly(value: string | Date | null | undefined): string | null {
  if (value == null) return null;
  if (value instanceof Date) { const year = value.getFullYear(); const month = String(value.getMonth() + 1).padStart(2, "0"); const day = String(value.getDate()).padStart(2, "0"); return year + "-" + month + "-" + day; }
  return String(value).slice(0, 10);
}

function normalizeMember<T extends MemberRecord>(member: T): T {
  return {
    ...member,
    date_of_birth: dateOnly(member.date_of_birth as string | Date | null),
    membership_date: dateOnly(member.membership_date as string | Date | null),
    baptism_date: dateOnly(member.baptism_date as string | Date | null),
  };
}

function memberNumber() {
  return "ACC-" + new Date().getFullYear() + "-" + randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase();
}

function memberFilters(search = "", status = "all") {
  const params: unknown[] = [];
  const conditions = ["deleted_at IS NULL"];
  if (search.trim()) {
    params.push("%" + search.trim() + "%");
    conditions.push("(concat_ws(' ', first_name, middle_name, last_name) ILIKE $" + params.length +
      " OR first_name ILIKE $" + params.length + " OR middle_name ILIKE $" + params.length +
      " OR last_name ILIKE $" + params.length + " OR preferred_name ILIKE $" + params.length +
      " OR member_number ILIKE $" + params.length + " OR phone_number ILIKE $" + params.length +
      " OR alternate_phone ILIKE $" + params.length + " OR email ILIKE $" + params.length + ")");
  }
  if (status !== "all") {
    params.push(status);
    conditions.push("membership_status = $" + params.length);
  }
  return { where: conditions.join(" AND "), params };
}

export async function listMembers(search = "", status = "all", limit = 250, offset = 0) {
  const filters = memberFilters(search, status);
  const params = [...filters.params, Math.max(1, Math.min(250, Math.trunc(limit))), Math.max(0, Math.trunc(offset))];
  const result = await databasePool.query<MemberRecord>(
    "SELECT " + columns + " FROM app.members WHERE " + filters.where +
    " ORDER BY created_at DESC, id DESC LIMIT $" + (params.length - 1) + " OFFSET $" + params.length, params,
  );
  return result.rows.map(normalizeMember);
}

export async function countMembers(search = "", status = "all") {
  const filters = memberFilters(search, status);
  const result = await databasePool.query<{ total: number }>(
    "SELECT count(*)::int AS total FROM app.members WHERE " + filters.where, filters.params,
  );
  return result.rows[0]?.total ?? 0;
}

export async function getMemberPortalRole(id: string) {
  const result = await databasePool.query('SELECT u.role FROM app.members m JOIN public."user" u ON u.id=m.auth_user_id WHERE m.id=$1 AND m.deleted_at IS NULL', [id]);
  return (result.rows[0]?.role as string | undefined) ?? "member";
}

export async function getMemberPortalStatus(id: string): Promise<{ linked: boolean; accountExists: boolean; emailVerified: boolean; latestInvitationAction: string | null } | null> {
 const result=await databasePool.query(
  `SELECT m.auth_user_id IS NOT NULL AS linked,u.id IS NOT NULL AS account_exists,coalesce(u."emailVerified",false) AS email_verified,
    (SELECT a.action FROM app.audit_log a WHERE a.resource='member' AND a.resource_id=m.id::text
      AND a.action IN ('member.portal_invitation_prepared','member.portal_invitation_sent','member.portal_invitation_failed','member.portal_invitation_orphaned')
      ORDER BY a.created_at DESC,a.id DESC LIMIT 1) AS latest_invitation_action
   FROM app.members m LEFT JOIN public."user" u ON u.id=m.auth_user_id WHERE m.id=$1 AND m.deleted_at IS NULL`,
  [id],
 );
 const row=result.rows[0];
 return row?{linked:Boolean(row.linked),accountExists:Boolean(row.account_exists),emailVerified:Boolean(row.email_verified),latestInvitationAction:typeof row.latest_invitation_action==="string"?row.latest_invitation_action:null}:null;
}

export async function getMember(id: string, includePrivate = false) {
  const result = await databasePool.query<MemberRecord>(
    "SELECT " + (includePrivate ? privateColumns + ", notes" : columns) +
    " FROM app.members WHERE id = $1 AND deleted_at IS NULL LIMIT 1", [id],
  );
  return result.rows[0] ? normalizeMember(result.rows[0]) : null;
}

async function auditMember(client: import("pg").PoolClient, actorId: string, action: string, memberId: string, metadata: Record<string, unknown> = {}) {
 await client.query("INSERT INTO app.audit_log (actor_user_id, action, resource, resource_id, metadata) VALUES ($1,$2,'member',$3,$4::jsonb)",[actorId,action,memberId,JSON.stringify(metadata)]);
}
export async function createMember(input: MemberInput, actorId: string) {
 const client=await databasePool.connect();
 try { await client.query("BEGIN");
 const result=await client.query<MemberRecord>("INSERT INTO app.members (member_number,first_name,middle_name,last_name,preferred_name,email,phone_number,alternate_phone,date_of_birth,gender,marital_status,address_line,ward,district,region,preferred_locale,membership_status,membership_date,baptism_status,baptism_date,ministry_interests,emergency_contact_name,emergency_contact_phone,notes,created_by,updated_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$25) RETURNING "+columns,[memberNumber(),input.firstName,input.middleName??null,input.lastName,input.preferredName??null,input.email??null,input.phoneNumber??null,input.alternatePhone??null,input.dateOfBirth??null,input.gender??null,input.maritalStatus??null,input.addressLine??null,input.ward??null,input.district??null,input.region??"Singida",input.preferredLocale??"sw",input.membershipStatus??"active",input.membershipDate??null,input.baptismStatus??"unknown",input.baptismDate??null,input.ministryInterests??[],input.emergencyContactName??null,input.emergencyContactPhone??null,input.notes??null,actorId]);
 const member=normalizeMember(result.rows[0]);await auditMember(client,actorId,"member.created",member.id,{member_number:member.member_number});await client.query("COMMIT");return member;
 } catch(error){await client.query("ROLLBACK").catch(()=>undefined);throw error;} finally{client.release();}
}
export async function updateMember(id: string, input: Partial<MemberInput>, actorId: string, canUpdatePrivate = false) {
 const client = await databasePool.connect();
 const fieldColumns: Partial<Record<keyof MemberInput, string>> = {
  firstName: "first_name", middleName: "middle_name", lastName: "last_name", preferredName: "preferred_name",
  email: "email", phoneNumber: "phone_number", alternatePhone: "alternate_phone", dateOfBirth: "date_of_birth",
  gender: "gender", maritalStatus: "marital_status", addressLine: "address_line", ward: "ward", district: "district",
  region: "region", preferredLocale: "preferred_locale", membershipStatus: "membership_status",
  membershipDate: "membership_date", baptismStatus: "baptism_status", baptismDate: "baptism_date",
  ministryInterests: "ministry_interests", emergencyContactName: "emergency_contact_name",
  emergencyContactPhone: "emergency_contact_phone", notes: "notes",
 };
 try {
  await client.query("BEGIN");
  const current = await client.query<{ id: string; auth_user_id: string | null; membership_status: string }>("SELECT id, auth_user_id, membership_status FROM app.members WHERE id=$1 AND deleted_at IS NULL FOR UPDATE", [id]);
  if (!current.rowCount) { await client.query("ROLLBACK"); return null; }
  const linkedUserId = current.rows[0].auth_user_id;
  const previousStatus = current.rows[0].membership_status;
  const assignments: string[] = [];
  const values: unknown[] = [id];
  const updatedFields: string[] = [];
  for (const [key, column] of Object.entries(fieldColumns) as [keyof MemberInput, string][]) {
   if (!Object.prototype.hasOwnProperty.call(input, key)) continue;
   if (!canUpdatePrivate && ["emergencyContactName", "emergencyContactPhone", "notes"].includes(key)) continue;
   const raw = input[key];
   let value: unknown = raw ?? null;
   if (key === "ministryInterests") value = raw ?? [];
   values.push(value);
   assignments.push(column + "=$" + values.length);
   updatedFields.push(key);
  }
  if (assignments.length) {
   values.push(actorId);
   assignments.push("updated_by=$" + values.length, "updated_at=now()");
   const result = await client.query<MemberRecord>(
    "UPDATE app.members SET " + assignments.join(",") + " WHERE id=$1 AND deleted_at IS NULL RETURNING " + columns,
    values,
   );
   const member = normalizeMember(result.rows[0]);
   await auditMember(client, actorId, "member.updated", id, { fields: updatedFields });
   if (linkedUserId && previousStatus === "active" && input.membershipStatus !== undefined && input.membershipStatus !== "active") {
    const account = await client.query<{ role: string | null }>('SELECT role FROM public."user" WHERE id=$1 FOR UPDATE', [linkedUserId]);
    const previousRole = account.rows[0]?.role ?? null;
    if (previousRole && previousRole !== "member") {
     await client.query(`UPDATE public."user" SET role='member' WHERE id=$1`, [linkedUserId]);
    }
    const revoked = await client.query('DELETE FROM public."session" WHERE "userId"=$1', [linkedUserId]);
    await auditMember(client, actorId, "member.portal_access_suspended", id, { target_user_id: linkedUserId, previous_role: previousRole, membership_status: input.membershipStatus, previous_membership_status: previousStatus, revoked_sessions: revoked.rowCount ?? 0 });
   }
   await client.query("COMMIT");
   return member;
  }
  await client.query("ROLLBACK");
  return null;
 } catch (error) {
  await client.query("ROLLBACK").catch(() => undefined);
  throw error;
 } finally {
  client.release();
 }
}
export async function archiveMember(id:string,actorId:string){
 const client=await databasePool.connect();
 try{await client.query("BEGIN");
 const result=await client.query("UPDATE app.members SET deleted_at=now(),updated_by=$2 WHERE id=$1 AND deleted_at IS NULL RETURNING id,member_number,auth_user_id",[id,actorId]);
 if(!result.rows[0]){await client.query("ROLLBACK");return false;}
 const linkedUserId = result.rows[0].auth_user_id as string | null;
 if (linkedUserId) {
  const account = await client.query<{ role: string | null }>('SELECT role FROM public."user" WHERE id=$1 FOR UPDATE', [linkedUserId]);
  const previousRole = account.rows[0]?.role ?? null;
  if (previousRole && previousRole !== "member") {
   await client.query(`UPDATE public."user" SET role='member' WHERE id=$1`, [linkedUserId]);
  }
  const revoked = await client.query('DELETE FROM public."session" WHERE "userId"=$1', [linkedUserId]);
  await auditMember(client,actorId,"member.portal_access_suspended",id,{target_user_id:linkedUserId,previous_role:previousRole,reason:"member_archived",revoked_sessions:revoked.rowCount ?? 0});
 }
 await auditMember(client,actorId,"member.archived",id,{member_number:result.rows[0].member_number});await client.query("COMMIT");return true;
 }catch(error){await client.query("ROLLBACK").catch(()=>undefined);throw error;}finally{client.release();}
}


export async function bulkCreateMembers(inputs: MemberInput[], actorId: string) {
 if(!inputs.length||inputs.length>500)throw new Error("MEMBER_IMPORT_LIMIT");
 const client=await databasePool.connect();
 try{
  await client.query("BEGIN");
  const emails=inputs.map(x=>x.email?.toLowerCase()).filter((x):x is string=>Boolean(x));
  if(emails.length){
   const existing=await client.query("SELECT lower(email) AS email FROM app.members WHERE deleted_at IS NULL AND lower(email)=ANY($1::text[]) FOR UPDATE",[emails]);
   if(existing.rowCount)throw Object.assign(new Error("MEMBER_IMPORT_DUPLICATE_EMAIL"),{code:"MEMBER_IMPORT_DUPLICATE_EMAIL"});
  }
  const created:MemberRecord[]=[];
  for(const input of inputs){
   const result=await client.query<MemberRecord>(
    "INSERT INTO app.members (member_number,first_name,middle_name,last_name,preferred_name,email,phone_number,alternate_phone,date_of_birth,gender,marital_status,address_line,ward,district,region,preferred_locale,membership_status,membership_date,baptism_status,baptism_date,ministry_interests,emergency_contact_name,emergency_contact_phone,notes,created_by,updated_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$25) RETURNING "+columns,
    [memberNumber(),input.firstName,input.middleName??null,input.lastName,input.preferredName??null,input.email??null,input.phoneNumber??null,input.alternatePhone??null,input.dateOfBirth??null,input.gender??null,input.maritalStatus??null,input.addressLine??null,input.ward??null,input.district??null,input.region??"Singida",input.preferredLocale??"sw",input.membershipStatus??"active",input.membershipDate??null,input.baptismStatus??"unknown",input.baptismDate??null,input.ministryInterests??[],input.emergencyContactName??null,input.emergencyContactPhone??null,input.notes??null,actorId]
   );
   const member=normalizeMember(result.rows[0]);created.push(member);
   await auditMember(client,actorId,"member.created",member.id,{member_number:member.member_number,source:"csv_import"});
  }
  await client.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'member.bulk_imported','member',NULL,$2::jsonb)",[actorId,JSON.stringify({imported_count:created.length,source:"csv"})]);
  await client.query("COMMIT");
  return {count:created.length,memberNumbers:created.map(x=>x.member_number)};
 }catch(error){await client.query("ROLLBACK").catch(()=>undefined);throw error}
 finally{client.release()}
}
