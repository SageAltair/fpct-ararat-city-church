import {databasePool} from "@/lib/auth";
import type {PoolClient} from "pg";
export async function listFunds(){return (await databasePool.query("SELECT id,fund_code,name FROM app.giving_funds WHERE is_active=true ORDER BY name")).rows}
export async function listExpenseCategories(){return (await databasePool.query("SELECT id,category_code,name FROM app.expense_categories WHERE is_active=true ORDER BY name")).rows}
export async function listGiving(){return (await databasePool.query("SELECT g.id,g.giving_number,g.donor_name,g.amount::text,g.currency,g.payment_method,g.payment_status,g.payment_reference,g.received_on,g.created_at,f.name AS fund_name,concat_ws(' ',m.first_name,m.last_name) AS member_name,g.reversal_of,EXISTS(SELECT 1 FROM app.giving_records reversal WHERE reversal.reversal_of=g.id) AS has_reversal FROM app.giving_records g JOIN app.giving_funds f ON f.id=g.fund_id LEFT JOIN app.members m ON m.id=g.member_id ORDER BY g.received_on DESC,g.created_at DESC LIMIT 300")).rows}
export async function recordGiving(v:Record<string,unknown>,actor:string){const c=await databasePool.connect();try{await c.query("BEGIN");const fund=await c.query("SELECT id FROM app.giving_funds WHERE id=$1 AND is_active=true FOR SHARE",[v.fundId]);if(!fund.rowCount)throw Object.assign(new Error("The selected giving fund is not active."),{code:"FUND_NOT_ACTIVE"});if(v.paymentMethod==="cash"){const periodStart=String(v.receivedOn).slice(0,7)+"-01";await c.query("SELECT pg_advisory_xact_lock(hashtext($1)::bigint)",["fpct-finance-period:"+periodStart]);const closed=await c.query("SELECT 1 FROM app.finance_period_closings WHERE period_start=$1::date AND status='closed'",[periodStart]);if(closed.rowCount)throw Object.assign(new Error("This cash period is closed. Record the contribution in an open period or ask an authorized finance reviewer to resolve the period."),{code:"FINANCE_PERIOD_CLOSED"});}const r=await c.query("INSERT INTO app.giving_records(fund_id,member_id,donor_name,amount,currency,payment_method,payment_status,payment_reference,received_on,notes,recorded_by) VALUES($1,$2,$3,$4,'TZS',$5,'recorded',$6,$7,$8,$9) RETURNING id,giving_number,amount::text,currency,payment_status,received_on",[v.fundId,v.memberId||null,v.donorName||null,v.amount,v.paymentMethod,v.reference||null,v.receivedOn,v.notes||null,actor]);await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'giving.recorded','giving_record',$2,$3::jsonb)",[actor,r.rows[0].id,JSON.stringify({giving_number:r.rows[0].giving_number,amount:r.rows[0].amount,currency:"TZS",payment_status:"recorded"})]);await c.query("COMMIT");return r.rows[0]}catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}}

export async function reverseGiving(id:string,actor:string,reason:string){const c=await databasePool.connect();try{await c.query("BEGIN");const o=await c.query("SELECT * FROM app.giving_records WHERE id=$1 FOR UPDATE",[id]);if(!o.rowCount||o.rows[0].reversal_of||o.rows[0].payment_status==="reversed"||o.rows[0].payment_status==="rejected")throw new Error("GIVING_NOT_REVERSIBLE");const original=o.rows[0];if(original.payment_method==="cash"){const period=await c.query("SELECT date_trunc('month',(now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date)::date AS period_start");const periodStart=String(period.rows[0].period_start).slice(0,10);await c.query("SELECT pg_advisory_xact_lock(hashtext($1)::bigint)",["fpct-finance-period:"+periodStart]);const closed=await c.query("SELECT 1 FROM app.finance_period_closings WHERE period_start=$1::date AND status='closed'",[periodStart]);if(closed.rowCount)throw Object.assign(new Error("This cash period is closed. The reversal cannot be posted to it."),{code:"FINANCE_PERIOD_CLOSED"});}const exists=await c.query("SELECT id FROM app.giving_records WHERE reversal_of=$1",[id]);if(exists.rowCount)throw new Error("ALREADY_REVERSED");const r=await c.query("INSERT INTO app.giving_records(fund_id,member_id,donor_name,amount,currency,payment_method,payment_status,payment_reference,received_on,notes,reversal_of,recorded_by) VALUES($1,$2,$3,$4,$5,$6,'reversed',$7,(now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date,$8,$9,$10) RETURNING id,giving_number",[original.fund_id,original.member_id,original.donor_name,original.amount,original.currency,original.payment_method,original.payment_reference,"Reversal: "+reason,id,actor]); // Keep the original ledger entry immutable. The linked reversal is the compensating entry.
await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'giving.reversed','giving_record',$2,$3::jsonb)",[actor,id,JSON.stringify({reversal_id:r.rows[0].id,reason})]);await c.query("COMMIT");return r.rows[0]}catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}}
export async function listExpenses(){return (await databasePool.query("SELECT e.id,e.expense_number,e.title,e.vendor_name,e.amount::text,e.currency,e.incurred_on,e.status,e.receipt_reference,e.payment_reference,e.receipt_url,e.created_at,c.name AS category_name,e.submitted_by AS submitted_by_id,e.approved_by AS approved_by_id,u.name AS submitted_by_name,au.name AS approved_by_name FROM app.expenses e JOIN app.expense_categories c ON c.id=e.category_id JOIN public.\"user\" u ON u.id=e.submitted_by LEFT JOIN public.\"user\" au ON au.id=e.approved_by ORDER BY e.incurred_on DESC,e.created_at DESC LIMIT 300")).rows}
export async function getExpenseReceipt(id:string){const r=await databasePool.query("SELECT receipt_url,title,status FROM app.expenses WHERE id=$1",[id]);return r.rows[0]??null}
export async function createExpense(v:Record<string,unknown>,actor:string){const c=await databasePool.connect();try{await c.query("BEGIN");const category=await c.query("SELECT id FROM app.expense_categories WHERE id=$1 AND is_active=true FOR SHARE",[v.categoryId]);if(!category.rowCount)throw Object.assign(new Error("The selected expense category is not active."),{code:"EXPENSE_CATEGORY_NOT_ACTIVE"});const r=await c.query("INSERT INTO app.expenses(category_id,title,description,vendor_name,amount,currency,incurred_on,receipt_reference,receipt_url,payment_method,status,submitted_by) VALUES($1,$2,$3,$4,$5,'TZS',$6,$7,$8,$9,'submitted',$10) RETURNING id,expense_number,title,amount::text,currency,status,incurred_on,receipt_url",[v.categoryId,v.title,v.description||null,v.vendorName||null,v.amount,v.incurredOn,v.receiptReference||null,v.receiptUrl||null,v.paymentMethod||null,actor]);await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'expense.submitted','expense',$2,$3::jsonb)",[actor,r.rows[0].id,JSON.stringify({expense_number:r.rows[0].expense_number,amount:r.rows[0].amount,currency:"TZS",receipt_attached:Boolean(v.receiptUrl)})]);await c.query("COMMIT");return r.rows[0]}catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}}
export async function decideExpense(id:string,actor:string,status:"approved"|"rejected",note:string){const c=await databasePool.connect();try{await c.query("BEGIN");const e=await c.query("SELECT id,expense_number,submitted_by,status FROM app.expenses WHERE id=$1 FOR UPDATE",[id]);if(!e.rowCount||e.rows[0].status!=="submitted")throw new Error("EXPENSE_NOT_PENDING");if(e.rows[0].submitted_by===actor)throw new Error("MAKER_CANNOT_APPROVE");const r=await c.query("UPDATE app.expenses SET status=$2,approved_by=$3,approved_at=now(),approval_note=$4 WHERE id=$1 RETURNING id,expense_number,status",[id,status,actor,note||null]);await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,$2,'expense',$3,$4::jsonb)",[actor,"expense."+status,id,JSON.stringify({expense_number:r.rows[0].expense_number,note})]);await c.query("COMMIT");return r.rows[0]}catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}}
export async function markExpensePaid(id:string,actor:string,paymentMethod:string,reference:string|null){const c=await databasePool.connect();try{await c.query("BEGIN");if(paymentMethod==="cash"){const period=await c.query("SELECT date_trunc('month',(now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date)::date AS period_start");const periodStart=String(period.rows[0].period_start).slice(0,10);await c.query("SELECT pg_advisory_xact_lock(hashtext($1)::bigint)",["fpct-finance-period:"+periodStart]);const closed=await c.query("SELECT 1 FROM app.finance_period_closings WHERE period_start=$1::date AND status='closed'",[periodStart]);if(closed.rowCount)throw Object.assign(new Error("This cash period is closed. The payment cannot be posted to it."),{code:"FINANCE_PERIOD_CLOSED"});}const r=await c.query("UPDATE app.expenses SET status='paid',paid_by=$2,paid_at=now(),payment_method=$3,payment_reference=coalesce($4,payment_reference) WHERE id=$1 AND status='approved' AND approved_by<>$2 AND submitted_by<>$2 RETURNING id,expense_number,status",[id,actor,paymentMethod,reference]);if(!r.rowCount){await c.query("COMMIT");return null}await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'expense.paid','expense',$2,$3::jsonb)",[actor,id,JSON.stringify({expense_number:r.rows[0].expense_number,payment_method:paymentMethod,payment_reference:reference})]);await c.query("COMMIT");return r.rows[0]}catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}}
export async function getFinanceDashboardQueue(actor:string){
 const result=await databasePool.query(
  "SELECT count(*) FILTER (WHERE status='submitted' AND submitted_by<>$1)::int AS pending_approval,count(*) FILTER (WHERE status='approved' AND submitted_by<>$1 AND approved_by<>$1)::int AS ready_to_pay FROM app.expenses",
  [actor],
 );
 return result.rows[0] as {pending_approval:number;ready_to_pay:number};
}

export async function getFinanceReport(from:string,to:string){const [totals,byFund,byExpense,monthly,pending]=await Promise.all([
databasePool.query("SELECT currency,coalesce(sum(CASE WHEN reversal_of IS NULL THEN amount ELSE -amount END) FILTER(WHERE payment_status IN ('recorded','pending_verification','verified','reversed')),0)::text AS net_giving FROM app.giving_records WHERE received_on BETWEEN $1 AND $2 GROUP BY currency",[from,to]),
databasePool.query("SELECT f.name,coalesce(sum(CASE WHEN g.reversal_of IS NULL THEN g.amount ELSE -g.amount END),0)::text AS amount FROM app.giving_funds f LEFT JOIN app.giving_records g ON g.fund_id=f.id AND g.received_on BETWEEN $1 AND $2 AND g.payment_status IN ('recorded','pending_verification','verified','reversed') GROUP BY f.id ORDER BY sum(CASE WHEN g.reversal_of IS NULL THEN g.amount ELSE -g.amount END) DESC",[from,to]),
databasePool.query("SELECT c.name,coalesce(sum(e.amount),0)::text AS amount FROM app.expense_categories c LEFT JOIN app.expenses e ON e.category_id=c.id AND (e.paid_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date BETWEEN $1 AND $2 AND e.status='paid' GROUP BY c.id ORDER BY sum(e.amount) DESC",[from,to]),
databasePool.query("SELECT to_char(month,'YYYY-MM') AS month,coalesce(giving,0)::text AS giving,coalesce(expenses,0)::text AS expenses FROM (SELECT date_trunc('month',d)::date AS month FROM generate_series($1::date,$2::date,'1 month') d) m LEFT JOIN LATERAL (SELECT sum(CASE WHEN reversal_of IS NULL THEN amount ELSE -amount END) AS giving FROM app.giving_records WHERE received_on BETWEEN $1 AND $2 AND date_trunc('month',received_on)=m.month AND payment_status IN ('recorded','pending_verification','verified','reversed')) g ON true LEFT JOIN LATERAL (SELECT sum(amount) AS expenses FROM app.expenses WHERE (paid_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date BETWEEN $1 AND $2 AND date_trunc('month',(paid_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date)=m.month AND status='paid') e ON true ORDER BY month",[from,to]),
databasePool.query("SELECT count(*)::int AS pending_expenses FROM app.expenses WHERE status='submitted'")
]);return {totals:totals.rows,byFund:byFund.rows,byExpense:byExpense.rows,monthly:monthly.rows,pending:pending.rows[0]}}

export async function updateExpenseReceipt(id:string,actor:string,receiptUrl:string|null,expectedReceiptUrl:string|null){
 const c=await databasePool.connect();
 try{
  await c.query("BEGIN");
  const current=await c.query("SELECT id,expense_number,status,receipt_url FROM app.expenses WHERE id=$1 FOR UPDATE",[id]);
  if(!current.rowCount||current.rows[0].status!=="submitted"||current.rows[0].receipt_url!==expectedReceiptUrl){
   await c.query("ROLLBACK");
   return null;
  }
  const updated=await c.query("UPDATE app.expenses SET receipt_url=$2 WHERE id=$1 RETURNING id,expense_number,receipt_url",[id,receiptUrl]);
  await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,$2,'expense',$3,$4::jsonb)",[
   actor,receiptUrl?"expense.receipt_replaced":"expense.receipt_removed",id,
   JSON.stringify({expense_number:updated.rows[0].expense_number,previous_receipt_attached:Boolean(expectedReceiptUrl),receipt_attached:Boolean(receiptUrl)})
  ]);
  await c.query("COMMIT");
  return updated.rows[0];
 }catch(error){await c.query("ROLLBACK");throw error}
 finally{c.release()}
}

export async function listExpenseReceiptReferences(filenames:string[]){
 if(!filenames.length)return [];
 const result=await databasePool.query(
  "SELECT id,expense_number,status,receipt_url FROM app.expenses WHERE receipt_url=ANY($1::text[])",
  [filenames],
 );
 return result.rows;
}

export async function reconcileQuarantinedExpenseReceipt(
 filename:string,
 actor:string,
 action:"restore"|"delete",
 operation:()=>Promise<void>,
){
 const c=await databasePool.connect();
 try{
  await c.query("BEGIN");
  const references=await c.query(
   "SELECT id,expense_number,status FROM app.expenses WHERE receipt_url=$1 FOR UPDATE",
   [filename],
  );
  if(action==="restore"&&!references.rowCount)throw new Error("RECEIPT_REFERENCE_MISSING");
  if(action==="delete"&&references.rowCount)throw new Error("RECEIPT_STILL_REFERENCED");
  await operation();
  await c.query(
   "INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,$2,'expense',$3,$4::jsonb)",
   [
    actor,
    action==="restore"?"expense.receipt_quarantine_restored":"expense.receipt_quarantine_deleted",
    references.rows[0]?.id??null,
    JSON.stringify({filename,expense_number:references.rows[0]?.expense_number??null}),
   ],
  );
  await c.query("COMMIT");
  return {expenseId:references.rows[0]?.id??null};
 }catch(error){await c.query("ROLLBACK");throw error}
 finally{c.release()}
}


type CashPeriodTotals={cashGiving:string;cashExpenses:string};
async function getCashPeriodTotals(client:PoolClient,periodStart:string):Promise<CashPeriodTotals>{
 const r=await client.query(
  "SELECT (SELECT coalesce(sum(CASE WHEN reversal_of IS NULL THEN amount ELSE -amount END),0)::text FROM app.giving_records WHERE payment_method='cash' AND payment_status IN ('recorded','pending_verification','verified','reversed') AND date_trunc('month',received_on)::date=$1::date) AS cash_giving,(SELECT coalesce(sum(amount),0)::text FROM app.expenses WHERE status='paid' AND payment_method='cash' AND date_trunc('month',(paid_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date)::date=$1::date) AS cash_expenses",
  [periodStart],
 );
 return {cashGiving:r.rows[0].cash_giving,cashExpenses:r.rows[0].cash_expenses};
}
export async function getCashPeriod(periodStart:string){
 const c=await databasePool.connect();
 try{
  const [period,previous,earlier,totals]=await Promise.all([
   c.query("SELECT period_start,opening_cash::text,cash_giving::text,cash_expenses::text,expected_cash::text,counted_cash::text,variance::text,notes,status,prepared_by,prepared_at,reviewed_by,reviewed_at FROM app.finance_period_closings WHERE period_start=$1",[periodStart]),
   c.query("SELECT period_start,counted_cash::text FROM app.finance_period_closings WHERE period_start=($1::date - interval '1 month')::date AND status='closed'",[periodStart]),
   c.query("SELECT 1 FROM app.finance_period_closings WHERE period_start<$1::date LIMIT 1",[periodStart]),
   getCashPeriodTotals(c,periodStart),
  ]);
  return {period:period.rows[0]??null,previousClosing:previous.rows[0]??null,hasEarlierClosings:Boolean(earlier.rowCount),totals};
 }finally{c.release()}
}
export async function prepareCashPeriod(periodStart:string,countedCash:string,initialOpeningCash:string|undefined,notes:string,actor:string){
 const c=await databasePool.connect();
 try{
  await c.query("BEGIN");
  await c.query("SELECT pg_advisory_xact_lock(hashtext($1)::bigint)",["fpct-finance-period:"+periodStart]);
  const calendar=await c.query("SELECT to_char(date_trunc('month',(now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date),'YYYY-MM-DD') AS current_month");
  if(periodStart>String(calendar.rows[0].current_month).slice(0,10))throw new Error("FINANCE_PERIOD_FUTURE");
  const existing=await c.query("SELECT status,prepared_by FROM app.finance_period_closings WHERE period_start=$1 FOR UPDATE",[periodStart]);
  if(existing.rowCount&&existing.rows[0].status==='closed')throw new Error("FINANCE_PERIOD_CLOSED");
  const previous=await c.query("SELECT counted_cash::text FROM app.finance_period_closings WHERE period_start=($1::date - interval '1 month')::date AND status='closed'",[periodStart]);
  const earlier=await c.query("SELECT 1 FROM app.finance_period_closings WHERE period_start<$1::date LIMIT 1",[periodStart]);
  if(!previous.rowCount&&earlier.rowCount)throw new Error("PREVIOUS_PERIOD_NOT_CLOSED");
  if(!previous.rowCount&&initialOpeningCash===undefined)throw new Error("INITIAL_OPENING_CASH_REQUIRED");
  const opening=previous.rows[0]?.counted_cash??initialOpeningCash;
  const totals=await getCashPeriodTotals(c,periodStart);
  const expected=(Number(opening)+Number(totals.cashGiving)-Number(totals.cashExpenses)).toFixed(2);
  const variance=(Number(countedCash)-Number(expected)).toFixed(2);
  if(Number(variance)!==0&&notes.trim().length<5)throw new Error('FINANCE_VARIANCE_NOTE_REQUIRED');
  const saved=await c.query(
   "INSERT INTO app.finance_period_closings(period_start,opening_cash,cash_giving,cash_expenses,expected_cash,counted_cash,variance,notes,status,prepared_by,prepared_at,reviewed_by,reviewed_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'prepared',$9,now(),NULL,NULL) ON CONFLICT(period_start) DO UPDATE SET opening_cash=EXCLUDED.opening_cash,cash_giving=EXCLUDED.cash_giving,cash_expenses=EXCLUDED.cash_expenses,expected_cash=EXCLUDED.expected_cash,counted_cash=EXCLUDED.counted_cash,variance=EXCLUDED.variance,notes=EXCLUDED.notes,prepared_by=EXCLUDED.prepared_by,prepared_at=now(),reviewed_by=NULL,reviewed_at=NULL WHERE app.finance_period_closings.status='prepared' RETURNING period_start,opening_cash::text,cash_giving::text,cash_expenses::text,expected_cash::text,counted_cash::text,variance::text,notes,status,prepared_by,prepared_at,reviewed_by,reviewed_at",
   [periodStart,opening,totals.cashGiving,totals.cashExpenses,expected,countedCash,variance,notes||null,actor],
  );
  if(!saved.rowCount)throw new Error("FINANCE_PERIOD_CLOSED");
  await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'finance.period_prepared','finance_period',$2,$3::jsonb)",[actor,periodStart,JSON.stringify({opening_cash:opening,cash_giving:totals.cashGiving,cash_expenses:totals.cashExpenses,expected_cash:expected,counted_cash:countedCash,variance,notes})]);
  await c.query("COMMIT");
  return saved.rows[0];
 }catch(error){await c.query("ROLLBACK");throw error}
 finally{c.release()}
}
export async function closeCashPeriod(periodStart:string,actor:string){
 const c=await databasePool.connect();
 try{
  await c.query("BEGIN");
  await c.query("SELECT pg_advisory_xact_lock(hashtext($1)::bigint)",["fpct-finance-period:"+periodStart]);
  const calendar=await c.query("SELECT to_char(date_trunc('month',(now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date),'YYYY-MM-DD') AS current_month");
  if(periodStart>String(calendar.rows[0].current_month).slice(0,10))throw new Error("FINANCE_PERIOD_FUTURE");
  if(periodStart>=String(calendar.rows[0].current_month).slice(0,10))throw new Error("FINANCE_PERIOD_NOT_COMPLETE");
  const current=await c.query("SELECT * FROM app.finance_period_closings WHERE period_start=$1 FOR UPDATE",[periodStart]);
  if(!current.rowCount||current.rows[0].status!=='prepared')throw new Error("FINANCE_PERIOD_NOT_PREPARED");
  if(current.rows[0].prepared_by===actor)throw new Error("FINANCE_REVIEWER_MUST_DIFFER");
  const previous=await c.query("SELECT 1 FROM app.finance_period_closings WHERE period_start=($1::date - interval '1 month')::date AND status='closed'",[periodStart]);
  const earlier=await c.query("SELECT 1 FROM app.finance_period_closings WHERE period_start<$1::date LIMIT 1",[periodStart]);
  if(!previous.rowCount&&earlier.rowCount)throw new Error("PREVIOUS_PERIOD_NOT_CLOSED");
  const totals=await getCashPeriodTotals(c,periodStart);
  const opening=Number(current.rows[0].opening_cash);
  const expected=(opening+Number(totals.cashGiving)-Number(totals.cashExpenses)).toFixed(2);
  const variance=(Number(current.rows[0].counted_cash)-Number(expected)).toFixed(2);
  if(Number(totals.cashGiving)!==Number(current.rows[0].cash_giving)||Number(totals.cashExpenses)!==Number(current.rows[0].cash_expenses)){
   const variance=(Number(current.rows[0].counted_cash)-Number(expected)).toFixed(2);
   const refreshed=await c.query("UPDATE app.finance_period_closings SET cash_giving=$2,cash_expenses=$3,expected_cash=$4,variance=$5,prepared_at=now(),reviewed_by=NULL,reviewed_at=NULL WHERE period_start=$1 RETURNING period_start,opening_cash::text,cash_giving::text,cash_expenses::text,expected_cash::text,counted_cash::text,variance::text,status",[periodStart,totals.cashGiving,totals.cashExpenses,expected,variance]);
   await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'finance.period_snapshot_refreshed','finance_period',$2,$3::jsonb)",[actor,periodStart,JSON.stringify({reason:'ledger_changed_after_preparation'})]);
   await c.query("COMMIT");
   return {closed:false,refreshed:true,period:refreshed.rows[0]};
  }
  if(Number(variance)!==0&&String(current.rows[0].notes??"").trim().length<5)throw new Error("FINANCE_VARIANCE_NOTE_REQUIRED");
  const closed=await c.query("UPDATE app.finance_period_closings SET status='closed',reviewed_by=$2,reviewed_at=now() WHERE period_start=$1 RETURNING period_start,opening_cash::text,cash_giving::text,cash_expenses::text,expected_cash::text,counted_cash::text,variance::text,status,prepared_by,reviewed_by,reviewed_at",[periodStart,actor]);
  await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'finance.period_closed','finance_period',$2,$3::jsonb)",[actor,periodStart,JSON.stringify({opening_cash:opening,cash_giving:totals.cashGiving,cash_expenses:totals.cashExpenses,expected_cash:expected,counted_cash:current.rows[0].counted_cash,variance:current.rows[0].variance,prepared_by:current.rows[0].prepared_by})]);
  await c.query("COMMIT");
  return {closed:true,refreshed:false,period:closed.rows[0]};
 }catch(error){await c.query("ROLLBACK");throw error}
 finally{c.release()}
}

export type GivingImportRow={fundCode:string;donorName:string|null;amount:string;paymentMethod:"cash"|"bank_transfer"|"mobile_money"|"cheque"|"other";receivedOn:string;reference:string;notes:string|null};
export type ExpenseImportRow={categoryCode:string;title:string;vendorName:string|null;amount:string;incurredOn:string;paymentMethod:"cash"|"bank_transfer"|"mobile_money"|"cheque"|"other"|null;reference:string;description:string|null};

export async function bulkImportGiving(rows:GivingImportRow[],actor:string){
 if(!rows.length||rows.length>500)throw new Error("FINANCE_IMPORT_LIMIT");
 const c=await databasePool.connect();
 try{
  await c.query("BEGIN");
  const codes=[...new Set(rows.map(x=>x.fundCode))];
  const funds=await c.query("SELECT id,fund_code FROM app.giving_funds WHERE is_active=true AND fund_code=ANY($1::text[]) FOR SHARE",[codes]);
  const fundMap=new Map(funds.rows.map(x=>[x.fund_code,x.id]));
  if(codes.some(code=>!fundMap.has(code)))throw Object.assign(new Error("FINANCE_IMPORT_FUND_NOT_FOUND"),{code:"FINANCE_IMPORT_FUND_NOT_FOUND"});
  const refs=rows.map(x=>x.reference);
  for(const ref of [...new Set(refs)].sort())await c.query("SELECT pg_advisory_xact_lock(hashtext($1)::bigint)",["fpct-finance-import-giving:"+ref]);
  const duplicate=await c.query("SELECT payment_reference FROM app.giving_records WHERE payment_reference=ANY($1::text[])",[refs]);
  if(duplicate.rowCount)throw Object.assign(new Error("FINANCE_IMPORT_DUPLICATE_REFERENCE"),{code:"FINANCE_IMPORT_DUPLICATE_REFERENCE"});
  const months=[...new Set(rows.filter(x=>x.paymentMethod==="cash").map(x=>x.receivedOn.slice(0,7)+"-01"))].sort();
  for(const month of months){
   await c.query("SELECT pg_advisory_xact_lock(hashtext($1)::bigint)",["fpct-finance-period:"+month]);
   const closed=await c.query("SELECT 1 FROM app.finance_period_closings WHERE period_start=$1::date AND status='closed'",[month]);
   if(closed.rowCount)throw Object.assign(new Error("FINANCE_PERIOD_CLOSED"),{code:"FINANCE_PERIOD_CLOSED"});
  }
  for(const row of rows){
   const result=await c.query("INSERT INTO app.giving_records(fund_id,donor_name,amount,currency,payment_method,payment_status,payment_reference,received_on,notes,recorded_by) VALUES($1,$2,$3,'TZS',$4,'recorded',$5,$6,$7,$8) RETURNING id,giving_number",
    [fundMap.get(row.fundCode),row.donorName,row.amount,row.paymentMethod,row.reference,row.receivedOn,row.notes,actor]);
   await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'giving.imported','giving_record',$2,$3::jsonb)",
    [actor,result.rows[0].id,JSON.stringify({giving_number:result.rows[0].giving_number,source:"csv_import",payment_status:"recorded"})]);
  }
  await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'giving.bulk_imported','giving_record',NULL,$2::jsonb)",
   [actor,JSON.stringify({imported_count:rows.length,source:"csv",payment_status:"recorded"})]);
  await c.query("COMMIT");return {count:rows.length};
 }catch(error){await c.query("ROLLBACK").catch(()=>undefined);throw error}finally{c.release()}
}

export async function bulkImportExpenses(rows:ExpenseImportRow[],actor:string){
 if(!rows.length||rows.length>500)throw new Error("FINANCE_IMPORT_LIMIT");
 const c=await databasePool.connect();
 try{
  await c.query("BEGIN");
  const codes=[...new Set(rows.map(x=>x.categoryCode))];
  const categories=await c.query("SELECT id,category_code FROM app.expense_categories WHERE is_active=true AND category_code=ANY($1::text[]) FOR SHARE",[codes]);
  const categoryMap=new Map(categories.rows.map(x=>[x.category_code,x.id]));
  if(codes.some(code=>!categoryMap.has(code)))throw Object.assign(new Error("FINANCE_IMPORT_CATEGORY_NOT_FOUND"),{code:"FINANCE_IMPORT_CATEGORY_NOT_FOUND"});
  const refs=rows.map(x=>x.reference);
  for(const ref of [...new Set(refs)].sort())await c.query("SELECT pg_advisory_xact_lock(hashtext($1)::bigint)",["fpct-finance-import-expense:"+ref]);
  const duplicate=await c.query("SELECT receipt_reference FROM app.expenses WHERE receipt_reference=ANY($1::text[])",[refs]);
  if(duplicate.rowCount)throw Object.assign(new Error("FINANCE_IMPORT_DUPLICATE_REFERENCE"),{code:"FINANCE_IMPORT_DUPLICATE_REFERENCE"});
  for(const row of rows){
   const result=await c.query("INSERT INTO app.expenses(category_id,title,description,vendor_name,amount,currency,incurred_on,receipt_reference,payment_method,status,submitted_by) VALUES($1,$2,$3,$4,$5,'TZS',$6,$7,$8,'submitted',$9) RETURNING id,expense_number",
    [categoryMap.get(row.categoryCode),row.title,row.description,row.vendorName,row.amount,row.incurredOn,row.reference,row.paymentMethod,actor]);
   await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'expense.imported_submitted','expense',$2,$3::jsonb)",
    [actor,result.rows[0].id,JSON.stringify({expense_number:result.rows[0].expense_number,source:"csv_import",status:"submitted"})]);
  }
  await c.query("INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata) VALUES($1,'expense.bulk_imported','expense',NULL,$2::jsonb)",
   [actor,JSON.stringify({imported_count:rows.length,source:"csv",status:"submitted"})]);
  await c.query("COMMIT");return {count:rows.length};
 }catch(error){await c.query("ROLLBACK").catch(()=>undefined);throw error}finally{c.release()}
}


export async function listGivingPage(requestedPage = 1, requestedPageSize = 25) {
 const count = await databasePool.query("SELECT count(*)::int AS total FROM app.giving_records");
 const total = Number(count.rows[0]?.total ?? 0);
 const pageSize = Math.max(1, Math.min(100, Math.floor(requestedPageSize) || 25));
 const totalPages = Math.max(1, Math.ceil(total / pageSize));
 const page = Math.min(Math.max(1, Math.floor(requestedPage) || 1), totalPages);
 const result = await databasePool.query(
  "SELECT g.id,g.giving_number,g.donor_name,g.amount::text,g.currency,g.payment_method,g.payment_status,g.payment_reference,g.received_on,g.created_at,f.name AS fund_name,concat_ws(' ',m.first_name,m.last_name) AS member_name,g.reversal_of,EXISTS(SELECT 1 FROM app.giving_records reversal WHERE reversal.reversal_of=g.id) AS has_reversal FROM app.giving_records g JOIN app.giving_funds f ON f.id=g.fund_id LEFT JOIN app.members m ON m.id=g.member_id ORDER BY g.received_on DESC,g.created_at DESC LIMIT $1 OFFSET $2",
  [pageSize, (page - 1) * pageSize],
 );
 return { records: result.rows, total, page, pageSize, totalPages };
}

export async function listExpensesPage(requestedPage = 1, requestedPageSize = 25) {
 const count = await databasePool.query("SELECT count(*)::int AS total FROM app.expenses");
 const total = Number(count.rows[0]?.total ?? 0);
 const pageSize = Math.max(1, Math.min(100, Math.floor(requestedPageSize) || 25));
 const totalPages = Math.max(1, Math.ceil(total / pageSize));
 const page = Math.min(Math.max(1, Math.floor(requestedPage) || 1), totalPages);
 const result = await databasePool.query(
  "SELECT e.id,e.expense_number,e.title,e.vendor_name,e.amount::text,e.currency,e.incurred_on,e.status,e.receipt_reference,e.payment_reference,e.receipt_url,e.created_at,c.name AS category_name,e.submitted_by AS submitted_by_id,e.approved_by AS approved_by_id,u.name AS submitted_by_name,au.name AS approved_by_name FROM app.expenses e JOIN app.expense_categories c ON c.id=e.category_id JOIN public.\"user\" u ON u.id=e.submitted_by LEFT JOIN public.\"user\" au ON au.id=e.approved_by ORDER BY e.incurred_on DESC,e.created_at DESC LIMIT $1 OFFSET $2",
  [pageSize, (page - 1) * pageSize],
 );
 return { records: result.rows, total, page, pageSize, totalPages };
}
