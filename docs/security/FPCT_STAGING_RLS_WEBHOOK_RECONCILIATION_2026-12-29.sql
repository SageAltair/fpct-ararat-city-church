-- FPCT STAGING ONLY. APPLIED to hbwisnsgduwnphqrmcjp on 2026-12-29.
-- Validated on an isolated app/public restore and against the live staging catalog.
-- Execution record and remaining Resend integration gates are in the companion runbook.
-- Execute as Supabase postgres from the staging project's SQL Editor.
-- This is deliberately outside database/migrations because staging's remote
-- migration history is divergent and the local app migration ledger is absent.
--
-- This script fails closed if the legacy email event table is no longer empty,
-- if required schema/role assumptions drift, or if unexpected policies exist.
-- It does not create a login or store a password. See the accompanying runbook.

BEGIN;

DO $preflight$
DECLARE
  v_count bigint;
  v_role record;
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Refusing: execute this staging repair as the Supabase postgres role.';
  END IF;

  IF to_regclass('app.schema_migrations') IS NOT NULL THEN
    RAISE EXCEPTION 'Refusing: app.schema_migrations now exists. Reconcile the app migration ledger before using this manual staging repair.';
  END IF;

  IF to_regclass('app.web_engagement_events') IS NULL
     OR to_regclass('app.automation_runs') IS NULL
     OR to_regclass('app.email_campaign_events') IS NULL
     OR to_regclass('app.email_campaign_recipients') IS NULL
     OR to_regclass('app.members') IS NULL
     OR to_regclass('app.audit_log') IS NULL THEN
    RAISE EXCEPTION 'Refusing: one or more expected FPCT application tables are missing.';
  END IF;

  SELECT count(*) INTO v_count FROM app.email_campaign_events;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Refusing: legacy app.email_campaign_events contains % rows. Stop and prepare a data-preserving conversion before removing its legacy recipient_email column.', v_count;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='app' AND table_name='email_campaign_events'
      AND column_name='id' AND data_type='bigint'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='app' AND table_name='email_campaign_events'
      AND column_name='recipient_email'
  ) THEN
    RAISE EXCEPTION 'Refusing: email_campaign_events no longer matches the inspected legacy schema (bigint id plus recipient_email). Re-audit before applying.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='app.email_campaign_events'::regclass
      AND conname='email_campaign_events_provider_event_id_key'
      AND contype='u'
  ) THEN
    RAISE EXCEPTION 'Refusing: provider_event_id unique constraint is missing.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='app'
      AND c.relname IN ('email_campaign_recipients','members','audit_log')
      AND NOT c.relrowsecurity
  ) THEN
    RAISE EXCEPTION 'Refusing: a webhook dependency table has RLS disabled. Re-audit dependency policy state first.';
  END IF;

  SELECT * INTO v_role FROM pg_roles WHERE rolname='fpct_staging_runtime';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Refusing: fpct_staging_runtime role is missing.';
  END IF;
  IF NOT v_role.rolcanlogin OR v_role.rolsuper
     OR v_role.rolcreaterole OR v_role.rolcreatedb OR v_role.rolbypassrls THEN
    RAISE EXCEPTION 'Refusing: fpct_staging_runtime has unsafe role attributes.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='app' AND tablename IN
      ('web_engagement_events','automation_runs','email_campaign_events')
      AND policyname NOT IN (
        'web_engagement_events_runtime_select',
        'web_engagement_events_runtime_insert',
        'web_engagement_events_runtime_delete',
        'automation_runs_runtime_select',
        'automation_runs_runtime_insert',
        'automation_runs_runtime_update',
        'email_campaign_events_webhook_owner_select',
        'email_campaign_events_webhook_owner_insert',
        'email_campaign_events_staging_runtime',
        'email_campaign_events_local_app'
      )
  ) THEN
    RAISE EXCEPTION 'Refusing: unexpected policies exist on one of the three target tables. Review them before replacing policy state.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='app'
      AND tablename IN ('email_campaign_recipients','members','audit_log')
      AND policyname NOT IN (
        'fpct_staging_runtime_access',
        'email_campaign_recipients_webhook_owner_select',
        'email_campaign_recipients_webhook_owner_update',
        'members_webhook_owner_select',
        'members_webhook_owner_update',
        'audit_log_webhook_owner_insert'
      )
  ) THEN
    RAISE EXCEPTION 'Refusing: unexpected policies exist on a webhook dependency table. Review them before proceeding.';
  END IF;
END
$preflight$;

-- Two NOLOGIN roles keep the function's data permissions separate from the
-- network login. The owner is deliberately NOT a superuser and cannot bypass RLS.
DO $roles$
DECLARE
  v_role record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='fpct_email_webhook_owner') THEN
    EXECUTE 'CREATE ROLE fpct_email_webhook_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS';
  ELSE
    SELECT * INTO v_role FROM pg_roles WHERE rolname='fpct_email_webhook_owner';
    IF v_role.rolcanlogin OR v_role.rolsuper OR v_role.rolcreatedb
       OR v_role.rolcreaterole OR v_role.rolbypassrls OR v_role.rolinherit THEN
      RAISE EXCEPTION 'Refusing: existing fpct_email_webhook_owner role has unsafe attributes.';
    END IF;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='fpct_email_webhook') THEN
    EXECUTE 'CREATE ROLE fpct_email_webhook NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS';
  ELSE
    SELECT * INTO v_role FROM pg_roles WHERE rolname='fpct_email_webhook';
    IF v_role.rolcanlogin OR v_role.rolsuper OR v_role.rolcreatedb
       OR v_role.rolcreaterole OR v_role.rolbypassrls OR v_role.rolinherit THEN
      RAISE EXCEPTION 'Refusing: existing fpct_email_webhook group has unsafe attributes.';
    END IF;
  END IF;

  -- Supabase automatically makes the administrative postgres role a member
  -- of newly created custom roles. Permit that platform-managed membership,
  -- but reject every other membership and any role inherited by the owner.
  IF EXISTS (
    SELECT 1 FROM pg_auth_members m
    JOIN pg_roles member_role ON member_role.oid=m.member
    WHERE member_role.rolname='fpct_email_webhook_owner'
  ) OR EXISTS (
    SELECT 1 FROM pg_auth_members m
    JOIN pg_roles parent_role ON parent_role.oid=m.roleid
    JOIN pg_roles member_role ON member_role.oid=m.member
    WHERE parent_role.rolname='fpct_email_webhook_owner'
      AND member_role.rolname <> 'postgres'
  ) THEN
    RAISE EXCEPTION 'Refusing: fpct_email_webhook_owner has unexpected role memberships.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_auth_members m
    JOIN pg_roles parent_role ON parent_role.oid=m.roleid
    JOIN pg_roles member_role ON member_role.oid=m.member
    WHERE parent_role.rolname='fpct_email_webhook'
      AND member_role.rolname NOT IN ('fpct_email_webhook_login','postgres')
  ) OR EXISTS (
    SELECT 1 FROM pg_auth_members m
    JOIN pg_roles r ON r.oid=m.member
    WHERE r.rolname='fpct_email_webhook'
  ) THEN
    RAISE EXCEPTION 'Refusing: fpct_email_webhook has unexpected role memberships.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_roles
    WHERE rolname='fpct_email_webhook_login'
      AND (NOT rolcanlogin OR rolsuper OR rolcreatedb OR rolcreaterole OR rolbypassrls)
  ) THEN
    RAISE EXCEPTION 'Refusing: existing fpct_email_webhook_login has unsafe role attributes.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_auth_members m
    JOIN pg_roles member_role ON member_role.oid=m.member
    JOIN pg_roles parent_role ON parent_role.oid=m.roleid
    WHERE member_role.rolname='fpct_email_webhook_login'
      AND parent_role.rolname <> 'fpct_email_webhook'
  ) THEN
    RAISE EXCEPTION 'Refusing: webhook login has unexpected role memberships.';
  END IF;
END
$roles$;

-- Reconcile the legacy event table in place. Its bigint primary key is retained;
-- the current local 0045/0046 files assumed a UUID key, so the staging function
-- below intentionally uses bigint for its internal RETURNING variable.
ALTER TABLE app.email_campaign_recipients
  ADD COLUMN IF NOT EXISTS failed_at timestamptz,
  ADD COLUMN IF NOT EXISTS suppressed_at timestamptz;

ALTER TABLE app.members
  ADD COLUMN IF NOT EXISTS email_delivery_suppressed_at timestamptz,
  ADD COLUMN IF NOT EXISTS email_delivery_suppressed_email text,
  ADD COLUMN IF NOT EXISTS email_delivery_suppression_reason text;

ALTER TABLE app.email_campaign_events
  ADD COLUMN IF NOT EXISTS matched_recipient_count integer NOT NULL DEFAULT 0;

DO $constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='app.members'::regclass
      AND conname='members_email_delivery_suppression_reason_check'
  ) THEN
    ALTER TABLE app.members
      ADD CONSTRAINT members_email_delivery_suppression_reason_check
      CHECK (
        email_delivery_suppression_reason IS NULL
        OR email_delivery_suppression_reason IN ('hard_bounce','provider_suppression')
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='app.email_campaign_events'::regclass
      AND conname='email_campaign_events_matched_recipient_count_check'
  ) THEN
    ALTER TABLE app.email_campaign_events
      ADD CONSTRAINT email_campaign_events_matched_recipient_count_check
      CHECK (matched_recipient_count >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='app.email_campaign_events'::regclass
      AND conname='email_campaign_events_provider_event_id_length'
  ) THEN
    ALTER TABLE app.email_campaign_events
      ADD CONSTRAINT email_campaign_events_provider_event_id_length
      CHECK (length(provider_event_id) BETWEEN 1 AND 256);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='app.email_campaign_events'::regclass
      AND conname='email_campaign_events_provider_message_id_length'
  ) THEN
    ALTER TABLE app.email_campaign_events
      ADD CONSTRAINT email_campaign_events_provider_message_id_length
      CHECK (length(provider_message_id) BETWEEN 1 AND 256);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='app.email_campaign_events'::regclass
      AND conname='email_campaign_events_link_host_length'
  ) THEN
    ALTER TABLE app.email_campaign_events
      ADD CONSTRAINT email_campaign_events_link_host_length
      CHECK (link_host IS NULL OR length(link_host) <= 255);
  END IF;
END
$constraints$;

-- The old event table is empty (verified immediately above). Remove its legacy
-- recipient_email column so the canonical event log never stores recipient PII.
ALTER TABLE app.email_campaign_events DROP COLUMN IF EXISTS recipient_email;

CREATE INDEX IF NOT EXISTS email_campaign_recipients_provider_idx
  ON app.email_campaign_recipients(provider_message_id)
  WHERE provider_message_id IS NOT NULL;

-- The function owner gets only the exact column privileges and RLS policies
-- needed by the verified webhook transaction.
GRANT USAGE ON SCHEMA app TO fpct_email_webhook_owner, fpct_email_webhook;
GRANT CREATE ON SCHEMA app TO fpct_email_webhook_owner;

ALTER TABLE app.email_campaign_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.web_engagement_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.automation_runs ENABLE ROW LEVEL SECURITY;

-- Runtime policies and column grants for anonymous website analytics.
DROP POLICY IF EXISTS web_engagement_events_runtime_select ON app.web_engagement_events;
DROP POLICY IF EXISTS web_engagement_events_runtime_insert ON app.web_engagement_events;
DROP POLICY IF EXISTS web_engagement_events_runtime_delete ON app.web_engagement_events;

CREATE POLICY web_engagement_events_runtime_select
  ON app.web_engagement_events FOR SELECT TO fpct_staging_runtime USING (true);
CREATE POLICY web_engagement_events_runtime_insert
  ON app.web_engagement_events FOR INSERT TO fpct_staging_runtime WITH CHECK (true);
CREATE POLICY web_engagement_events_runtime_delete
  ON app.web_engagement_events FOR DELETE TO fpct_staging_runtime USING (true);

REVOKE ALL PRIVILEGES ON TABLE app.web_engagement_events
  FROM fpct_staging_runtime, PUBLIC, anon, authenticated;
GRANT SELECT (event_type,page_path,target_path,visitor_hash,created_at)
  ON app.web_engagement_events TO fpct_staging_runtime;
GRANT INSERT (event_type,page_path,target_path,visitor_hash)
  ON app.web_engagement_events TO fpct_staging_runtime;
GRANT DELETE ON app.web_engagement_events TO fpct_staging_runtime;
REVOKE ALL PRIVILEGES ON SEQUENCE app.web_engagement_events_id_seq
  FROM fpct_staging_runtime, PUBLIC, anon, authenticated;
GRANT USAGE ON SEQUENCE app.web_engagement_events_id_seq TO fpct_staging_runtime;

-- Automation history: insert the run, read history, and update only completion
-- fields. The runtime cannot delete or rewrite the automation key/start time.
DROP POLICY IF EXISTS automation_runs_runtime_select ON app.automation_runs;
DROP POLICY IF EXISTS automation_runs_runtime_insert ON app.automation_runs;
DROP POLICY IF EXISTS automation_runs_runtime_update ON app.automation_runs;

CREATE POLICY automation_runs_runtime_select
  ON app.automation_runs FOR SELECT TO fpct_staging_runtime USING (true);
CREATE POLICY automation_runs_runtime_insert
  ON app.automation_runs FOR INSERT TO fpct_staging_runtime WITH CHECK (true);
CREATE POLICY automation_runs_runtime_update
  ON app.automation_runs FOR UPDATE TO fpct_staging_runtime
  USING (true) WITH CHECK (true);

REVOKE ALL PRIVILEGES ON TABLE app.automation_runs
  FROM fpct_staging_runtime, PUBLIC, anon, authenticated;
GRANT SELECT (id,automation_key,status,started_at,completed_at,result,error)
  ON app.automation_runs TO fpct_staging_runtime;
GRANT INSERT (automation_key,status)
  ON app.automation_runs TO fpct_staging_runtime;
GRANT UPDATE (status,completed_at,result,error)
  ON app.automation_runs TO fpct_staging_runtime;

-- The webhook's SECURITY DEFINER owner receives SELECT/UPDATE access to only
-- the fields it reads or changes, plus INSERT into the append-only audit/event logs.
DROP POLICY IF EXISTS email_campaign_events_staging_runtime ON app.email_campaign_events;
DROP POLICY IF EXISTS email_campaign_events_local_app ON app.email_campaign_events;
DROP POLICY IF EXISTS email_campaign_events_webhook_owner_select ON app.email_campaign_events;
DROP POLICY IF EXISTS email_campaign_events_webhook_owner_insert ON app.email_campaign_events;

CREATE POLICY email_campaign_events_webhook_owner_select
  ON app.email_campaign_events FOR SELECT TO fpct_email_webhook_owner USING (true);
CREATE POLICY email_campaign_events_webhook_owner_insert
  ON app.email_campaign_events FOR INSERT TO fpct_email_webhook_owner
  WITH CHECK (matched_recipient_count >= 0);

DROP POLICY IF EXISTS email_campaign_recipients_webhook_owner_select ON app.email_campaign_recipients;
DROP POLICY IF EXISTS email_campaign_recipients_webhook_owner_update ON app.email_campaign_recipients;
CREATE POLICY email_campaign_recipients_webhook_owner_select
  ON app.email_campaign_recipients FOR SELECT TO fpct_email_webhook_owner
  USING (provider_message_id IS NOT NULL);
CREATE POLICY email_campaign_recipients_webhook_owner_update
  ON app.email_campaign_recipients FOR UPDATE TO fpct_email_webhook_owner
  USING (provider_message_id IS NOT NULL)
  WITH CHECK (provider_message_id IS NOT NULL);

DROP POLICY IF EXISTS members_webhook_owner_select ON app.members;
DROP POLICY IF EXISTS members_webhook_owner_update ON app.members;
CREATE POLICY members_webhook_owner_select
  ON app.members FOR SELECT TO fpct_email_webhook_owner
  USING (id IN (
    SELECT member_id FROM app.email_campaign_recipients
    WHERE provider_message_id IS NOT NULL
  ));
CREATE POLICY members_webhook_owner_update
  ON app.members FOR UPDATE TO fpct_email_webhook_owner
  USING (id IN (
    SELECT member_id FROM app.email_campaign_recipients
    WHERE provider_message_id IS NOT NULL
  ))
  WITH CHECK (id IN (
    SELECT member_id FROM app.email_campaign_recipients
    WHERE provider_message_id IS NOT NULL
  ));

DROP POLICY IF EXISTS audit_log_webhook_owner_insert ON app.audit_log;
CREATE POLICY audit_log_webhook_owner_insert
  ON app.audit_log FOR INSERT TO fpct_email_webhook_owner
  WITH CHECK (
    actor_user_id IS NULL
    AND resource='member'
    AND action IN (
      'member.email_delivery_suppressed',
      'member.email_consent_revoked_by_complaint'
    )
  );

REVOKE ALL PRIVILEGES ON TABLE app.email_campaign_events
  FROM fpct_staging_runtime, fpct_email_webhook, PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON SEQUENCE app.email_campaign_events_id_seq
  FROM fpct_staging_runtime, fpct_email_webhook, PUBLIC, anon, authenticated;

REVOKE ALL PRIVILEGES ON TABLE app.email_campaign_events, app.email_campaign_recipients,
  app.members, app.audit_log FROM fpct_email_webhook_owner;
REVOKE ALL PRIVILEGES ON SEQUENCE app.email_campaign_events_id_seq FROM fpct_email_webhook_owner;

GRANT SELECT (id,provider_event_id) ON app.email_campaign_events TO fpct_email_webhook_owner;
GRANT INSERT (provider_event_id,provider_message_id,event_type,occurred_at,link_host,matched_recipient_count)
  ON app.email_campaign_events TO fpct_email_webhook_owner;
GRANT USAGE ON SEQUENCE app.email_campaign_events_id_seq TO fpct_email_webhook_owner;

GRANT SELECT (member_id,provider_message_id,recipient_email,delivered_at,delivery_delayed_at,bounced_at,complained_at,opened_at,clicked_at,failed_at,suppressed_at)
  ON app.email_campaign_recipients TO fpct_email_webhook_owner;
GRANT UPDATE (delivered_at,delivery_delayed_at,bounced_at,complained_at,opened_at,clicked_at,failed_at,suppressed_at,updated_at)
  ON app.email_campaign_recipients TO fpct_email_webhook_owner;

GRANT SELECT (id,email_communications_consent)
  ON app.members TO fpct_email_webhook_owner;
GRANT UPDATE (email_delivery_suppressed_at,email_delivery_suppressed_email,email_delivery_suppression_reason,email_communications_consent,email_consent_at,email_consent_source)
  ON app.members TO fpct_email_webhook_owner;

GRANT INSERT (actor_user_id,action,resource,resource_id,metadata)
  ON app.audit_log TO fpct_email_webhook_owner;

-- Create the function as postgres, then transfer it to the constrained NOLOGIN
-- owner. The owner is not a superuser and does not have BYPASSRLS.
CREATE OR REPLACE FUNCTION app.persist_resend_campaign_event(
  p_provider_event_id text,
  p_provider_message_id text,
  p_event_type text,
  p_occurred_at timestamptz,
  p_link_host text,
  p_recipient_email text,
  p_suppression_reason text DEFAULT NULL,
  p_revoke_consent boolean DEFAULT false
)
RETURNS TABLE (duplicate boolean, matched integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, app
AS $function$
DECLARE
  v_member_ids uuid[];
  v_matched integer := 0;
  v_inserted_id bigint;
  v_member_id uuid;
BEGIN
  IF p_provider_event_id IS NULL OR length(p_provider_event_id) NOT BETWEEN 1 AND 256
    OR p_provider_message_id IS NULL OR length(p_provider_message_id) NOT BETWEEN 1 AND 256
    OR p_event_type IS NULL OR p_event_type NOT IN (
      'email.sent','email.delivered','email.delivery_delayed','email.bounced',
      'email.complained','email.opened','email.clicked','email.failed','email.suppressed'
    )
    OR p_occurred_at IS NULL
    OR (p_link_host IS NOT NULL AND length(p_link_host) > 255)
    OR p_recipient_email IS NULL OR length(p_recipient_email) NOT BETWEEN 3 AND 320
    OR p_recipient_email <> lower(btrim(p_recipient_email))
  THEN
    RAISE EXCEPTION 'Invalid Resend event persistence arguments.' USING ERRCODE = '22023';
  END IF;

  IF (p_suppression_reason = 'hard_bounce' AND p_event_type <> 'email.bounced')
    OR (p_suppression_reason = 'provider_suppression' AND p_event_type <> 'email.suppressed')
    OR (p_suppression_reason IS NOT NULL AND p_suppression_reason NOT IN ('hard_bounce','provider_suppression'))
  THEN
    RAISE EXCEPTION 'Invalid email suppression reason.' USING ERRCODE = '22023';
  END IF;
  IF p_revoke_consent AND NOT (
    p_event_type = 'email.complained'
    OR (p_event_type = 'email.suppressed' AND p_suppression_reason IS NULL)
  ) THEN
    RAISE EXCEPTION 'Consent revocation is not valid for this event.' USING ERRCODE = '22023';
  END IF;

  SELECT array_agg(matched_rows.member_id), count(*)::integer
    INTO v_member_ids, v_matched
  FROM (
    SELECT r.member_id
    FROM app.email_campaign_recipients AS r
    WHERE r.provider_message_id = p_provider_message_id
      AND lower(r.recipient_email) = p_recipient_email
    FOR UPDATE
  ) AS matched_rows;

  INSERT INTO app.email_campaign_events
    (provider_event_id,provider_message_id,event_type,occurred_at,link_host,matched_recipient_count)
  VALUES
    (p_provider_event_id,p_provider_message_id,p_event_type,p_occurred_at,p_link_host,v_matched)
  ON CONFLICT (provider_event_id) DO NOTHING
  RETURNING id INTO v_inserted_id;

  IF v_inserted_id IS NULL THEN
    RETURN QUERY SELECT true,v_matched;
    RETURN;
  END IF;

  UPDATE app.email_campaign_recipients AS r
  SET delivered_at = CASE WHEN p_event_type='email.delivered' THEN coalesce(r.delivered_at,p_occurred_at) ELSE r.delivered_at END,
      delivery_delayed_at = CASE WHEN p_event_type='email.delivery_delayed' THEN coalesce(r.delivery_delayed_at,p_occurred_at) ELSE r.delivery_delayed_at END,
      bounced_at = CASE WHEN p_event_type='email.bounced' THEN coalesce(r.bounced_at,p_occurred_at) ELSE r.bounced_at END,
      complained_at = CASE WHEN p_event_type='email.complained' THEN coalesce(r.complained_at,p_occurred_at) ELSE r.complained_at END,
      opened_at = CASE WHEN p_event_type='email.opened' THEN coalesce(r.opened_at,p_occurred_at) ELSE r.opened_at END,
      clicked_at = CASE WHEN p_event_type='email.clicked' THEN coalesce(r.clicked_at,p_occurred_at) ELSE r.clicked_at END,
      failed_at = CASE WHEN p_event_type='email.failed' THEN coalesce(r.failed_at,p_occurred_at) ELSE r.failed_at END,
      suppressed_at = CASE WHEN p_event_type='email.suppressed' OR p_suppression_reason IS NOT NULL THEN coalesce(r.suppressed_at,p_occurred_at) ELSE r.suppressed_at END,
      updated_at = now()
  WHERE r.provider_message_id=p_provider_message_id
    AND lower(r.recipient_email)=p_recipient_email
    AND p_event_type <> 'email.sent';

  IF p_suppression_reason IS NOT NULL AND v_matched > 0 THEN
    UPDATE app.members AS m
    SET email_delivery_suppressed_at=p_occurred_at,
        email_delivery_suppressed_email=p_recipient_email,
        email_delivery_suppression_reason=p_suppression_reason
    WHERE m.id=ANY(v_member_ids);

    FOR v_member_id IN SELECT DISTINCT unnest(v_member_ids)
    LOOP
      INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata)
      VALUES (
        NULL,'member.email_delivery_suppressed','member',v_member_id::text,
        jsonb_build_object('provider','resend','reason',p_suppression_reason,
          'providerMessageId',p_provider_message_id,'providerEventId',p_provider_event_id)
      );
    END LOOP;
  END IF;

  IF p_revoke_consent AND v_matched > 0 THEN
    FOR v_member_id IN
      UPDATE app.members AS m
      SET email_communications_consent=false,
          email_consent_at=NULL,
          email_consent_source='resend_complaint'
      WHERE m.id=ANY(v_member_ids)
        AND m.email_communications_consent=true
      RETURNING m.id
    LOOP
      INSERT INTO app.audit_log(actor_user_id,action,resource,resource_id,metadata)
      VALUES (
        NULL,'member.email_consent_revoked_by_complaint','member',v_member_id::text,
        jsonb_build_object('provider','resend','providerMessageId',p_provider_message_id,
          'providerEventId',p_provider_event_id)
      );
    END LOOP;
  END IF;

  RETURN QUERY SELECT false,v_matched;
END;
$function$;

-- Supabase grants postgres admin membership with SET FALSE when custom roles are created.
-- Enable SET for the owner transfer; the NOLOGIN owner remains isolated from
-- the network login and is not inherited by it.
GRANT fpct_email_webhook_owner TO postgres WITH SET TRUE, INHERIT FALSE;

ALTER FUNCTION app.persist_resend_campaign_event(text,text,text,timestamptz,text,text,text,boolean)
  OWNER TO fpct_email_webhook_owner;
REVOKE CREATE ON SCHEMA app FROM fpct_email_webhook_owner;

-- Supabase's SQL execution role is not a PostgreSQL superuser. Once ownership
-- changes, assume the function owner for its ACL and comment operations.
SET LOCAL ROLE fpct_email_webhook_owner;
REVOKE ALL ON FUNCTION app.persist_resend_campaign_event(text,text,text,timestamptz,text,text,text,boolean)
  FROM PUBLIC, fpct_staging_runtime, fpct_email_webhook, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.persist_resend_campaign_event(text,text,text,timestamptz,text,text,text,boolean)
  TO fpct_email_webhook;

COMMENT ON FUNCTION app.persist_resend_campaign_event(text,text,text,timestamptz,text,text,text,boolean)
  IS 'Narrow SECURITY DEFINER entry point for verified Resend webhook events. Dedicated webhook login receives EXECUTE only; function owner has column-scoped privileges and RLS policies.';
RESET ROLE;

-- Remove any accidental direct privileges from the network group.
REVOKE ALL PRIVILEGES ON TABLE app.email_campaign_events, app.email_campaign_recipients,
  app.members, app.audit_log FROM fpct_email_webhook;
REVOKE ALL PRIVILEGES ON SEQUENCE app.email_campaign_events_id_seq
  FROM fpct_email_webhook;

DO $login_acl$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='fpct_email_webhook_login') THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE app.email_campaign_events, app.email_campaign_recipients, app.members, app.audit_log FROM fpct_email_webhook_login';
    EXECUTE 'REVOKE ALL PRIVILEGES ON SEQUENCE app.email_campaign_events_id_seq FROM fpct_email_webhook_login';
    EXECUTE 'REVOKE ALL ON FUNCTION app.persist_resend_campaign_event(text,text,text,timestamptz,text,text,text,boolean) FROM fpct_email_webhook_login';
  END IF;
END
$login_acl$;

GRANT USAGE ON SCHEMA app TO fpct_email_webhook;

COMMIT;

-- AFTER this transaction, provision a separate LOGIN role with a generated
-- password using the Supabase Dashboard's database role controls. Grant only
-- fpct_email_webhook to that login (INHERIT TRUE, SET FALSE), then set
-- EMAIL_WEBHOOK_DATABASE_URL in the Vercel preview environment. Never put the
-- password in this file, source control, chat, or the app's general DB URL.
