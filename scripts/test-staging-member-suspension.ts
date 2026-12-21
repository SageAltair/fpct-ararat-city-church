import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { databasePool } from "../src/lib/auth";
import { archiveMember, updateMember } from "../src/modules/members/infrastructure/repository";

const actorId = randomUUID();
const targetUserId = randomUUID();
const memberId = randomUUID();
const memberNumber = "QA-SUSPEND-" + randomUUID().slice(0, 8).toUpperCase();
const sessionId = randomUUID();
const sessionToken = randomUUID() + randomUUID();

async function main() {
  let userCreated = false;
  let memberCreated = false;
  try {
    await databasePool.query(
      'INSERT INTO public."user" (id,name,email,"emailVerified","createdAt","updatedAt",role,banned) VALUES ($1,$2,$3,true,now(),now(),\'super_admin\',false),($4,$5,$6,true,now(),now(),\'pastor\',false)',
      [actorId, "FPCT QA Actor", "qa-actor-" + actorId + "@example.invalid", targetUserId, "FPCT QA Target", "qa-target-" + targetUserId + "@example.invalid"],
    );
    userCreated = true;
    await databasePool.query(
      "INSERT INTO app.members (id,member_number,auth_user_id,first_name,last_name,membership_status,created_by,updated_by) VALUES ($1,$2,$3,'QA','Suspension','active',$4,$4)",
      [memberId, memberNumber, targetUserId, actorId],
    );
    memberCreated = true;
    await databasePool.query(
      'INSERT INTO public."session" (id,"expiresAt",token,"updatedAt","userId") VALUES ($1,now()+interval \'1 day\',$2,now(),$3)',
      [sessionId, sessionToken, targetUserId],
    );

    const suspended = await updateMember(memberId, { membershipStatus: "inactive" }, actorId, true);
    assert.equal(suspended?.membership_status, "inactive");
    const suspendedState = await databasePool.query<{ role: string; sessions: number; audit_count: number }>(
      'SELECT u.role,(SELECT count(*)::int FROM public."session" s WHERE s."userId"=u.id) AS sessions,(SELECT count(*)::int FROM app.audit_log a WHERE a.resource_id=$2 AND a.action=\'member.portal_access_suspended\') AS audit_count FROM public."user" u WHERE u.id=$1',
      [targetUserId, memberId],
    );
    assert.equal(suspendedState.rows[0]?.role, "member", "inactive membership must remove elevated role");
    assert.equal(suspendedState.rows[0]?.sessions, 0, "inactive membership must revoke all existing sessions");
    assert.equal(suspendedState.rows[0]?.audit_count, 1, "suspension must be audited");

    const reactivated = await updateMember(memberId, { membershipStatus: "active" }, actorId, true);
    assert.equal(reactivated?.membership_status, "active");
    const reactivatedState = await databasePool.query<{ role: string; sessions: number }>(
      'SELECT u.role,(SELECT count(*)::int FROM public."session" s WHERE s."userId"=u.id) AS sessions FROM public."user" u WHERE u.id=$1',
      [targetUserId],
    );
    assert.equal(reactivatedState.rows[0]?.role, "member", "reactivation must not restore elevated permissions");
    assert.equal(reactivatedState.rows[0]?.sessions, 0, "reactivation must not recreate sessions");

    await databasePool.query('UPDATE public."user" SET role=\'pastor\' WHERE id=$1', [targetUserId]);
    await databasePool.query(
      'INSERT INTO public."session" (id,"expiresAt",token,"updatedAt","userId") VALUES ($1,now()+interval \'1 day\',$2,now(),$3)',
      [randomUUID(), randomUUID() + randomUUID(), targetUserId],
    );
    assert.equal(await archiveMember(memberId, actorId), true);
    const archivedState = await databasePool.query<{ role: string; sessions: number; archived: boolean }>(
      'SELECT u.role,(SELECT count(*)::int FROM public."session" s WHERE s."userId"=u.id) AS sessions,EXISTS(SELECT 1 FROM app.members m WHERE m.id=$2 AND m.deleted_at IS NOT NULL) AS archived FROM public."user" u WHERE u.id=$1',
      [targetUserId, memberId],
    );
    assert.equal(archivedState.rows[0]?.role, "member", "archiving must remove elevated role");
    assert.equal(archivedState.rows[0]?.sessions, 0, "archiving must revoke all sessions");
    assert.equal(archivedState.rows[0]?.archived, true, "member record must be archived");
    console.log("PASS: staging member suspension, session revocation, reactivation safety, archival and audit verified.");
  } finally {
    await databasePool.query("DELETE FROM app.audit_log WHERE resource_id=$1 OR actor_user_id=$2", [memberId, actorId]).catch(() => undefined);
    if (memberCreated) await databasePool.query("DELETE FROM app.members WHERE id=$1", [memberId]).catch(() => undefined);
    await databasePool.query('DELETE FROM public."session" WHERE "userId"=$1', [targetUserId]).catch(() => undefined);
    if (userCreated) await databasePool.query('DELETE FROM public."user" WHERE id=ANY($1::text[])', [[actorId, targetUserId]]).catch(() => undefined);
    await databasePool.end();
  }
}

main().catch((error) => {
  console.error("FAIL: staging member suspension test:", error);
  process.exitCode = 1;
});
