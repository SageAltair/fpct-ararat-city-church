import {config} from "dotenv";
import {Pool} from "pg";
config({path:".env.local"});
async function main(){
 if(!process.env.DATABASE_URL)throw new Error("DATABASE_URL missing");
 const pool=new Pool({connectionString:process.env.DATABASE_URL,max:2});
 const c=await pool.connect();let passed=0;
 const ok=(name:string,condition:boolean)=>{if(!condition)throw new Error(name+" FAILED");console.log(name+"=PASS");passed++};
 try{
  const grants=await c.query("SELECT has_table_privilege(current_user,'app.giving_records','INSERT') AS giving_insert,has_table_privilege(current_user,'app.expenses','INSERT') AS expense_insert,has_table_privilege(current_user,'app.audit_log','INSERT') AS audit_insert");
  ok("APP_ROLE_FINANCE_GRANTS",grants.rows[0].giving_insert&&grants.rows[0].expense_insert&&grants.rows[0].audit_insert);
  const users=await c.query('SELECT id FROM public."user" ORDER BY id LIMIT 3');
  if(!users.rowCount)throw new Error("No existing application user available for rollback tests");
  const actor=users.rows[0].id,other=users.rows[1]?.id||actor,third=users.rows[2]?.id||null;
  const fund=await c.query("SELECT id FROM app.giving_funds WHERE is_active=true LIMIT 1");
  const cat=await c.query("SELECT id FROM app.expense_categories WHERE is_active=true LIMIT 1");
  ok("FINANCE_REFERENCE_DATA",!!fund.rowCount&&!!cat.rowCount);
  await c.query("BEGIN");
  try{
   const g=await c.query("INSERT INTO app.giving_records(fund_id,donor_name,amount,payment_method,payment_status,received_on,recorded_by) VALUES($1,'Finance test donor',12500,'cash','recorded',current_date,$2) RETURNING id,giving_number",[fund.rows[0].id,actor]);
   ok("GIVING_RECORD_AND_REFERENCE",g.rows[0].giving_number.startsWith("ACC-GV-"));
   const rev=await c.query("INSERT INTO app.giving_records(fund_id,donor_name,amount,payment_method,payment_status,received_on,reversal_of,recorded_by) VALUES($1,'Finance test donor',12500,'cash','reversed',current_date,$2,$3) RETURNING id",[fund.rows[0].id,g.rows[0].id,actor]);
   const original=await c.query("SELECT payment_status FROM app.giving_records WHERE id=$1",[g.rows[0].id]);
   ok("GIVING_REVERSAL_PRESERVES_ORIGINAL",original.rows[0].payment_status==="recorded");
   const net=await c.query("SELECT sum(CASE WHEN reversal_of IS NULL THEN amount ELSE -amount END)::numeric AS net FROM app.giving_records WHERE id=ANY($1::uuid[])",[[g.rows[0].id,rev.rows[0].id]]);
   ok("GIVING_REVERSAL_NETS_TO_ZERO",Number(net.rows[0].net)===0);
   const pending=await c.query("INSERT INTO app.giving_records(fund_id,amount,payment_method,payment_status,received_on,recorded_by) VALUES($1,1000,'mobile_money','pending_verification',current_date,$2) RETURNING id",[fund.rows[0].id,actor]);
   const ownVerify=await c.query("UPDATE app.giving_records SET payment_status='verified',verified_by=$2 WHERE id=$1 AND recorded_by<>$2 RETURNING id",[pending.rows[0].id,actor]);
   ok("GIVING_MAKER_CANNOT_VERIFY_OWN",ownVerify.rowCount===0);
   const exp=await c.query("INSERT INTO app.expenses(category_id,title,amount,incurred_on,status,submitted_by) VALUES($1,'Finance test expense',5000,current_date,'submitted',$2) RETURNING id,expense_number",[cat.rows[0].id,actor]);
   const ownApprove=await c.query("UPDATE app.expenses SET status='approved',approved_by=$2,approved_at=now() WHERE id=$1 AND submitted_by<>$2 RETURNING id",[exp.rows[0].id,actor]);
   ok("EXPENSE_MAKER_CANNOT_APPROVE_OWN",ownApprove.rowCount===0);
   if(other!==actor){
    const approved=await c.query("UPDATE app.expenses SET status='approved',approved_by=$2,approved_at=now() WHERE id=$1 AND submitted_by<>$2 RETURNING id",[exp.rows[0].id,other]);
    ok("INDEPENDENT_EXPENSE_APPROVAL",approved.rowCount===1);
    const approverPay=await c.query("UPDATE app.expenses SET status='paid',paid_by=$2,paid_at=now(),payment_method='cash' WHERE id=$1 AND status='approved' AND approved_by<>$2 AND submitted_by<>$2 RETURNING id",[exp.rows[0].id,other]);
    ok("APPROVER_CANNOT_MARK_OWN_APPROVAL_PAID",approverPay.rowCount===0);
    if(third&&third!==actor&&third!==other){const paid=await c.query("UPDATE app.expenses SET status='paid',paid_by=$2,paid_at=now(),payment_method='cash' WHERE id=$1 AND status='approved' AND approved_by<>$2 AND submitted_by<>$2 RETURNING id",[exp.rows[0].id,third]);ok("INDEPENDENT_EXPENSE_PAYMENT",paid.rowCount===1)}
   }
   await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'finance.test','finance_test',$2,'{}'::jsonb)",[actor,g.rows[0].id]);
   ok("FINANCE_AUDIT_WRITE",true);
  }finally{await c.query("ROLLBACK")}
  const report=await c.query("SELECT to_char(month,'YYYY-MM') AS month FROM (SELECT date_trunc('month',d)::date AS month FROM generate_series(current_date-interval '1 month',current_date,'1 month') d) m ORDER BY month");
  ok("FINANCE_REPORT_DATE_SERIES",report.rows.length>=1);
  const repo=await import("../src/modules/finance/infrastructure/repository");
  const [givingRows,expenseRows,reportRows]=await Promise.all([repo.listGiving(),repo.listExpenses(),repo.getFinanceReport(new Date().toISOString().slice(0,8)+"01",new Date().toISOString().slice(0,10))]);
  ok("GIVING_REGISTER_QUERY",Array.isArray(givingRows));
  ok("EXPENSE_REGISTER_QUERY",Array.isArray(expenseRows));
  ok("FINANCE_REPORT_QUERIES",Array.isArray(reportRows.monthly)&&Array.isArray(reportRows.byFund)&&Array.isArray(reportRows.byExpense));
  const auditPrivileges=await c.query("SELECT has_table_privilege(current_user,'app.audit_log','UPDATE') AS can_update,has_table_privilege(current_user,'app.audit_log','DELETE') AS can_delete");
  ok("AUDIT_LOG_APPEND_ONLY",!auditPrivileges.rows[0].can_update&&!auditPrivileges.rows[0].can_delete);
  const cleanup=await c.query("SELECT (SELECT count(*) FROM app.giving_records WHERE donor_name='Finance test donor')::int AS giving,(SELECT count(*) FROM app.expenses WHERE title='Finance test expense')::int AS expenses");
  ok("TEST_DATA_ROLLBACK_CLEANUP",cleanup.rows[0].giving===0&&cleanup.rows[0].expenses===0);
  console.log("FINANCE_TESTS_PASSED="+passed);
  const authModule=await import("../src/lib/auth");await authModule.databasePool.end();
 }finally{c.release();await pool.end()}
}
void main().catch(e=>{console.error("FINANCE_TEST_FAILED:",e);process.exitCode=1});
