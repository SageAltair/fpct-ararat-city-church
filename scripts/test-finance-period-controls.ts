import {config} from "dotenv";
import {Pool} from "pg";
import {randomUUID} from "node:crypto";
config({path:".env.local"});
async function main(){
 if(!process.env.DATABASE_URL)throw new Error("DATABASE_URL missing");
 const pool=new Pool({connectionString:process.env.DATABASE_URL,max:1});
 const c=await pool.connect();let passed=0;
 const ok=(name:string,value:boolean)=>{if(!value)throw new Error(name+" FAILED");console.log(name+"=PASS");passed++};
 try{
  const grants=await c.query("SELECT has_table_privilege(current_user,'app.finance_period_closings','SELECT') AS can_read,has_table_privilege(current_user,'app.finance_period_closings','INSERT') AS can_insert,has_table_privilege(current_user,'app.finance_period_closings','UPDATE') AS can_update");
  ok("FINANCE_PERIOD_RUNTIME_GRANTS",grants.rows[0].can_read&&grants.rows[0].can_insert&&grants.rows[0].can_update);
  await c.query("BEGIN");
  const reviewer="finance-period-test-"+randomUUID();
  await c.query('INSERT INTO public."user"(id,name,email,"emailVerified","createdAt","updatedAt") VALUES($1,$2,$3,false,now(),now())',[reviewer,"Finance Period Test Reviewer",reviewer+"@example.invalid"]);
  const users=await c.query('SELECT id FROM public."user" WHERE id<>$1 ORDER BY id LIMIT 1',[reviewer]);
  if(!users.rowCount)throw new Error("An existing application user is required for period review tests.");
  const fund=await c.query("SELECT id FROM app.giving_funds WHERE is_active=true LIMIT 1");
  const category=await c.query("SELECT id FROM app.expense_categories WHERE is_active=true LIMIT 1");
  if(!fund.rowCount||!category.rowCount)throw new Error("Finance reference data is missing.");
  const period="2099-01-01",actor=users.rows[0].id;
  try{
   const historic=await c.query("INSERT INTO app.giving_records(fund_id,amount,payment_method,payment_status,received_on,recorded_by) VALUES($1,75,'cash','recorded','2099-01-15',$2) RETURNING id",[fund.rows[0].id,actor]);
   await c.query("INSERT INTO app.finance_period_closings(period_start,opening_cash,cash_giving,cash_expenses,expected_cash,counted_cash,variance,status,prepared_by,reviewed_by,reviewed_at) VALUES($1,100,50,20,130,125,-5,'closed',$2,$3,now())",[period,actor,reviewer]);
   ok("CLOSED_PERIOD_RECORD",true);
   const reversal=await c.query("INSERT INTO app.giving_records(fund_id,amount,payment_method,payment_status,received_on,reversal_of,recorded_by) VALUES($1,75,'cash','reversed',current_date,$2,$3) RETURNING id",[fund.rows[0].id,historic.rows[0].id,actor]);
   const preserved=await c.query("SELECT payment_status FROM app.giving_records WHERE id=$1",[historic.rows[0].id]);
   ok("CLOSED_PERIOD_ALLOWS_CURRENT_PERIOD_COMPENSATING_REVERSAL",reversal.rowCount===1&&preserved.rows[0].payment_status==="recorded");
   await c.query("SAVEPOINT giving_guard");let givingBlocked=false;
   try{await c.query("INSERT INTO app.giving_records(fund_id,amount,payment_method,payment_status,received_on,recorded_by) VALUES($1,100,'cash','recorded','2099-01-15',$2)",[fund.rows[0].id,actor])}catch(e){givingBlocked=(e as {code?:string;message?:string}).code==="23514"&&(e as {message?:string}).message?.includes("FINANCE_PERIOD_CLOSED")===true;await c.query("ROLLBACK TO SAVEPOINT giving_guard")}
   ok("CLOSED_PERIOD_BLOCKS_NEW_GIVING",givingBlocked);
   const expense=await c.query("INSERT INTO app.expenses(category_id,title,amount,incurred_on,status,submitted_by) VALUES($1,'Period lock test expense',25,'2099-01-10','submitted',$2) RETURNING id",[category.rows[0].id,actor]);
   await c.query("SAVEPOINT expense_guard");let expenseBlocked=false;
   try{await c.query("UPDATE app.expenses SET status='paid',approved_by=$2,approved_at=now(),paid_by=$3,paid_at='2099-01-15T12:00:00Z',payment_method='cash' WHERE id=$1",[expense.rows[0].id,reviewer,actor])}catch(e){expenseBlocked=(e as {code?:string;message?:string}).code==="23514"&&(e as {message?:string}).message?.includes("FINANCE_PERIOD_CLOSED")===true;await c.query("ROLLBACK TO SAVEPOINT expense_guard")}
   ok("CLOSED_PERIOD_BLOCKS_NEW_CASH_PAYMENT",expenseBlocked);
   await c.query("SAVEPOINT close_guard");let closeImmutable=false;
   try{await c.query("UPDATE app.finance_period_closings SET status='prepared' WHERE period_start=$1",[period])}catch(e){closeImmutable=(e as {code?:string;message?:string}).code==="23514"&&(e as {message?:string}).message?.includes("FINANCE_PERIOD_CLOSED")===true;await c.query("ROLLBACK TO SAVEPOINT close_guard")}
   ok("CLOSED_PERIOD_SNAPSHOT_IMMUTABLE",closeImmutable);
  }finally{await c.query("ROLLBACK")}
  const leftovers=await c.query("SELECT count(*)::int AS count FROM app.finance_period_closings WHERE period_start=$1",[period]);
  ok("PERIOD_TEST_ROLLBACK_CLEANUP",leftovers.rows[0].count===0);
  console.log("FINANCE_PERIOD_TESTS_PASSED="+passed);
 }finally{await c.query("ROLLBACK").catch(()=>undefined);c.release();await pool.end()}
}
void main().catch(e=>{console.error("FINANCE_PERIOD_TEST_FAILED:",e);process.exitCode=1});