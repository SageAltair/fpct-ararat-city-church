import { databasePool } from "@/lib/auth";
import type { PoolClient } from "pg";

export async function recordContentAudit(
  actor: string,
  action: string,
  resourceId: string,
  metadata: Record<string, unknown> = {},
  client?: PoolClient,
) {
  const db = client ?? databasePool;
  await db.query(
    "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,$2,'church_content',$3,$4::jsonb)",
    [actor, action, resourceId, JSON.stringify(metadata)],
  );
}