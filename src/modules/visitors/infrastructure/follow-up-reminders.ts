import { databasePool } from "@/lib/auth";

export async function createDailyVisitorFollowUpReminders(){
 const client=await databasePool.connect();
 try{
  await client.query("BEGIN");
  const due=await client.query("SELECT count(*)::int AS due_count FROM app.visitors WHERE archived_at IS NULL AND next_follow_up_at<=(now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date AND status NOT IN ('converted','archived')");
  const dueCount=due.rows[0]?.due_count??0;
  if(!dueCount){await client.query("COMMIT");return {dueCount:0,recipientsNotified:0}}
  const recipients=await client.query(
   "SELECT u.id,coalesce((SELECT m.preferred_locale FROM app.members m WHERE m.auth_user_id=u.id AND m.deleted_at IS NULL LIMIT 1),'sw') AS locale,count(v.id)::int AS due_count FROM public.\"user\" u JOIN app.visitors v ON v.archived_at IS NULL AND v.next_follow_up_at<=(now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date AND v.status NOT IN ('converted','archived') AND (v.assigned_to=u.id OR v.assigned_to IS NULL) WHERE u.role=ANY($1::text[]) AND coalesce(u.banned,false)=false AND (NOT EXISTS(SELECT 1 FROM app.members m WHERE m.auth_user_id=u.id) OR EXISTS(SELECT 1 FROM app.members m WHERE m.auth_user_id=u.id AND m.deleted_at IS NULL AND m.membership_status='active')) GROUP BY u.id,locale",
   [["super_admin","church_admin","pastor","secretary"]]
  );
  let recipientsNotified=0;
  for(const recipient of recipients.rows){
   const count=Number(recipient.due_count);
   const title=recipient.locale==="en"?"Visitor follow-ups due":"Wageni wanahitaji ufuatiliaji";
   const body=recipient.locale==="en"
    ? `${count} visitor follow-up(s) are assigned to you or awaiting assignment. Open the visitor directory to review and record the next action.`
    : `Wageni ${count} wamekupangiwa au bado hawajapangiwa mhusika. Fungua orodha ya wageni ili kukagua na kurekodi hatua inayofuata.`;
   const inserted=await client.query(
    "INSERT INTO app.notifications(recipient_user_id,title,body,notification_type,link_url) SELECT $1,$2,$3,'general','/admin/visitors' WHERE NOT EXISTS(SELECT 1 FROM app.notifications n WHERE n.recipient_user_id=$1 AND n.link_url='/admin/visitors' AND n.title=$2 AND n.created_at >= ((now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date::timestamp AT TIME ZONE 'Africa/Dar_es_Salaam')) RETURNING id",
    [recipient.id,title,body]
   );
   recipientsNotified+=inserted.rowCount??0;
  }
  await client.query("COMMIT");
  return {dueCount,recipientsNotified};
 }catch(error){await client.query("ROLLBACK").catch(()=>undefined);throw error}
 finally{client.release()}
}
