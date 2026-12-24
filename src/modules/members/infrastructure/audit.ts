import type { PoolClient } from "pg";
import { databasePool } from "@/lib/auth";

export type MemberAuditMetadata = Record<string, unknown>;

/** Write a member event to the same transaction as the change whenever possible. */
export async function recordMemberAudit(
  client: PoolClient | null,
  actorId: string,
  action: string,
  memberId: string | null,
  metadata: MemberAuditMetadata = {},
) {
  const db = client ?? databasePool;
  await db.query(
    "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,$2,'member',$3,$4::jsonb)",
    [actorId, action, memberId, JSON.stringify(metadata)],
  );
}
