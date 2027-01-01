-- READ-ONLY post-apply verification for FPCT staging.
-- Run only after the reviewed reconciliation SQL has been separately approved
-- and applied. This file performs SELECTs only and does not alter database state.

-- 1. RLS state for the three target tables and the function dependencies.
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS force_rls,
  pg_get_userbyid(c.relowner) AS owner
FROM pg_class c
JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='app'
  AND c.relname IN (
    'web_engagement_events','automation_runs','email_campaign_events',
    'email_campaign_recipients','members','audit_log'
  )
ORDER BY c.relname;

-- 2. Exact policy inventory. email_campaign_events must have no runtime policy.
SELECT tablename,policyname,roles,cmd,qual,with_check
FROM pg_policies
WHERE schemaname='app'
  AND tablename IN (
    'web_engagement_events','automation_runs','email_campaign_events',
    'email_campaign_recipients','members','audit_log'
  )
ORDER BY tablename,policyname;

-- 3. Runtime least-privilege checks. Expected FALSE: runtime_has_engagement_update,
-- runtime_can_update_automation_key, runtime_can_delete_automation_runs, and all
-- runtime_can_*_email_events values. Expected TRUE for the permitted operations.
SELECT
  has_column_privilege('fpct_staging_runtime','app.web_engagement_events','event_type','SELECT') AS engagement_select_event_type,
  has_column_privilege('fpct_staging_runtime','app.web_engagement_events','visitor_hash','SELECT') AS engagement_select_visitor_hash,
  has_column_privilege('fpct_staging_runtime','app.web_engagement_events','event_type','INSERT') AS engagement_insert_event_type,
  has_table_privilege('fpct_staging_runtime','app.web_engagement_events','DELETE') AS engagement_delete,
  has_table_privilege('fpct_staging_runtime','app.web_engagement_events','UPDATE') AS runtime_has_engagement_update,
  has_column_privilege('fpct_staging_runtime','app.automation_runs','id','SELECT') AS automation_select_id,
  has_column_privilege('fpct_staging_runtime','app.automation_runs','automation_key','INSERT') AS automation_insert_key,
  has_column_privilege('fpct_staging_runtime','app.automation_runs','status','UPDATE') AS automation_update_status,
  has_column_privilege('fpct_staging_runtime','app.automation_runs','automation_key','UPDATE') AS runtime_can_update_automation_key,
  has_table_privilege('fpct_staging_runtime','app.automation_runs','DELETE') AS runtime_can_delete_automation_runs,
  has_table_privilege('fpct_staging_runtime','app.email_campaign_events','SELECT') AS runtime_can_select_email_events,
  has_table_privilege('fpct_staging_runtime','app.email_campaign_events','INSERT') AS runtime_can_insert_email_events,
  has_table_privilege('fpct_staging_runtime','app.email_campaign_events','UPDATE') AS runtime_can_update_email_events,
  has_table_privilege('fpct_staging_runtime','app.email_campaign_events','DELETE') AS runtime_can_delete_email_events;

-- 4. Function-owner and network-group role boundaries.
SELECT
  r.rolname,
  r.rolcanlogin,
  r.rolsuper,
  r.rolcreatedb,
  r.rolcreaterole,
  r.rolbypassrls,
  has_schema_privilege(r.rolname,'app','USAGE') AS app_schema_usage,
  CASE WHEN r.rolname='fpct_email_webhook_owner'
    THEN has_column_privilege(r.rolname,'app.email_campaign_recipients','delivered_at','UPDATE')
    ELSE NULL END AS owner_can_update_delivery_timestamp,
  CASE WHEN r.rolname='fpct_email_webhook'
    THEN has_function_privilege(r.rolname,'app.persist_resend_campaign_event(text,text,text,timestamp with time zone,text,text,text,boolean)','EXECUTE')
    ELSE NULL END AS group_can_execute_webhook_function
FROM pg_roles r
WHERE r.rolname IN ('fpct_email_webhook_owner','fpct_email_webhook','fpct_email_webhook_login')
ORDER BY r.rolname;

-- 5. Login direct-access check (returns NULLs until the login is provisioned).
SELECT
  CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname='fpct_email_webhook_login')
    THEN pg_has_role('fpct_email_webhook_login','fpct_email_webhook','USAGE')
    ELSE NULL END AS login_inherits_webhook_group,
  CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname='fpct_email_webhook_login')
    THEN pg_has_role('fpct_email_webhook_login','fpct_email_webhook_owner','USAGE')
    ELSE NULL END AS login_inherits_function_owner,
  CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname='fpct_email_webhook_login')
    THEN has_function_privilege('fpct_email_webhook_login','app.persist_resend_campaign_event(text,text,text,timestamp with time zone,text,text,text,boolean)','EXECUTE')
    ELSE NULL END AS login_can_execute_function,
  CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname='fpct_email_webhook_login')
    THEN has_table_privilege('fpct_email_webhook_login','app.email_campaign_events','SELECT')
    ELSE NULL END AS login_has_direct_event_select,
  CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname='fpct_email_webhook_login')
    THEN has_table_privilege('fpct_email_webhook_login','app.email_campaign_events','INSERT')
    ELSE NULL END AS login_has_direct_event_insert,
  CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname='fpct_email_webhook_login')
    THEN has_table_privilege('fpct_email_webhook_login','app.email_campaign_recipients','SELECT')
    ELSE NULL END AS login_has_direct_recipient_select,
  CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname='fpct_email_webhook_login')
    THEN has_table_privilege('fpct_email_webhook_login','app.members','UPDATE')
    ELSE NULL END AS login_has_direct_member_update,
  CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname='fpct_email_webhook_login')
    THEN has_table_privilege('fpct_email_webhook_login','app.audit_log','INSERT')
    ELSE NULL END AS login_has_direct_audit_insert;

-- 6. Public-role schema boundary remains closed.
SELECT
  has_schema_privilege('anon','app','USAGE') AS anon_app_schema_usage,
  has_schema_privilege('authenticated','app','USAGE') AS authenticated_app_schema_usage;
