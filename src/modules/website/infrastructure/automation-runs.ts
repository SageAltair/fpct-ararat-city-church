import { databasePool } from "@/lib/auth";

export async function beginAutomationRun(key:string):Promise<string|null>{
 try{const r=await databasePool.query("INSERT INTO app.automation_runs(automation_key,status) VALUES($1,'running') RETURNING id",[key]);return r.rows[0]?.id??null}
 catch(error){console.warn("Automation run logging is unavailable",error);return null}
}
export async function finishAutomationRun(id:string|null,status:"succeeded"|"partial"|"failed",result:Record<string,unknown>={},error:string|null=null){
 if(!id)return;
 try{await databasePool.query("UPDATE app.automation_runs SET status=$2,completed_at=now(),result=$3::jsonb,error=$4 WHERE id=$1 AND status='running'",[id,status,JSON.stringify(result),error?.slice(0,1000)??null])}
 catch(e){console.warn("Automation run completion could not be recorded",e)}
}
export async function getAutomationHistory(){
 const r=await databasePool.query(`SELECT DISTINCT ON(automation_key) automation_key,status,started_at,completed_at,result,error
  FROM app.automation_runs ORDER BY automation_key,started_at DESC LIMIT 20`);
 return r.rows;
}
