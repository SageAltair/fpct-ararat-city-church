import { databasePool } from "@/lib/auth";

export async function recordContentAudit(
  actor: string,
  action: string,
  resourceId: string,
  metadata: Record<string, unknown> = {},
) {
  await databasePool.query(
    "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,$2,'church_content',$3,$4::jsonb)",
    [actor, action, resourceId, JSON.stringify(metadata)],
  );
}
