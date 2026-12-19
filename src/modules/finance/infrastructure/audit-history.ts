import {databasePool} from "@/lib/auth";

export type FinanceAuditFilters={from:string;to:string;action:string;resource:string;page:number};
export async function getFinanceAuditHistory(filters:FinanceAuditFilters){
 const limit=50,offset=(filters.page-1)*limit;
 const values:unknown[]=[filters.from,filters.to];
 let where="a.created_at >= $1::date AND a.created_at < ($2::date + interval '1 day') AND a.resource IN ('giving_record','expense','finance_period')";
 if(filters.action){values.push(filters.action);where+=" AND a.action=$"+values.length}
 if(filters.resource){values.push(filters.resource);where+=" AND a.resource=$"+values.length}
 const count=await databasePool.query("SELECT count(*)::int AS total FROM app.audit_log a WHERE "+where,values);
 const rows=await databasePool.query(
  "SELECT a.id,a.action,a.resource,a.resource_id,a.metadata,a.created_at,a.actor_user_id,coalesce(u.name,'Former or unavailable user') AS actor_name FROM app.audit_log a LEFT JOIN public.\"user\" u ON u.id=a.actor_user_id WHERE "+where+" ORDER BY a.created_at DESC,a.id DESC LIMIT "+limit+" OFFSET "+offset,
  values,
 );
 return {rows:rows.rows,total:count.rows[0]?.total??0,page:filters.page,pageCount:Math.max(1,Math.ceil(Number(count.rows[0]?.total??0)/limit))};
}
