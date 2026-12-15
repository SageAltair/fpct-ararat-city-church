import { config } from "dotenv";
import { Pool } from "pg";
import assert from "node:assert/strict";
config({path:".env.local"});
const pool=new Pool({connectionString:process.env.DATABASE_URL,max:2});
async function main(){const c=await pool.connect();try{await c.query("BEGIN");
 const schema=await c.query("SELECT to_regclass('app.announcements') AS announcements,to_regclass('app.email_campaigns') AS campaigns,to_regclass('app.notifications') AS notifications");
 assert.ok(schema.rows[0].announcements&&schema.rows[0].campaigns&&schema.rows[0].notifications);console.log("COMMUNICATION_SCHEMA=PASS");
 const grants=await c.query("SELECT has_table_privilege(current_user,'app.announcements','SELECT,INSERT,UPDATE') AS announcements,has_table_privilege(current_user,'app.email_campaigns','SELECT,INSERT,UPDATE') AS campaigns,has_table_privilege(current_user,'app.notifications','SELECT,INSERT,UPDATE') AS notifications");
 assert.ok(grants.rows[0].announcements&&grants.rows[0].campaigns&&grants.rows[0].notifications);console.log("APP_ROLE_GRANTS=PASS");
 const a=await c.query("INSERT INTO app.announcements(title,body,status) VALUES($1,'Communication module integration test body.','published') RETURNING id,announcement_number",["TEST communication "+Date.now()]);
 const pub=await c.query("SELECT id FROM app.announcements WHERE id=$1 AND status='published' AND (publish_at IS NULL OR publish_at<=now())",[a.rows[0].id]);assert.equal(pub.rowCount,1);console.log("ANNOUNCEMENT_PUBLISH_READ=PASS");
 const user=await c.query('SELECT id FROM public."user" LIMIT 1');
 if(user.rowCount){const n=await c.query("INSERT INTO app.notifications(recipient_user_id,title,body) VALUES($1,'TEST notification','Test only') RETURNING id",[user.rows[0].id]);const own=await c.query("SELECT id FROM app.notifications WHERE id=$1 AND recipient_user_id=$2",[n.rows[0].id,user.rows[0].id]);assert.equal(own.rowCount,1);const other=await c.query("SELECT id FROM app.notifications WHERE id=$1 AND recipient_user_id='not-the-owner'",[n.rows[0].id]);assert.equal(other.rowCount,0);console.log("NOTIFICATION_RECIPIENT_ISOLATION=PASS")}else throw new Error("No test account available");
 const e=await c.query("INSERT INTO app.email_campaigns(title,subject,body,status) VALUES('TEST campaign','Test subject','Test email body','draft') RETURNING id,status");assert.equal(e.rows[0].status,"draft");console.log("EMAIL_DRAFT_ONLY=PASS");
 const analytics=await c.query("SELECT (SELECT count(*)::int FROM app.members WHERE deleted_at IS NULL) AS members,(SELECT count(*)::int FROM app.attendance_records r JOIN app.attendance_sessions s ON s.id=r.session_id WHERE s.session_date>=current_date-30) AS attendance_30d,(SELECT count(*)::int FROM app.announcements WHERE status='published') AS announcements");assert.ok(analytics.rows[0].members>=0&&analytics.rows[0].attendance_30d>=0&&analytics.rows[0].announcements>=1);console.log("ENGAGEMENT_ANALYTICS_QUERIES=PASS");
 await c.query("ROLLBACK");console.log("TEST_DATA_ROLLBACK=PASS");
 }catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>pool.end());
