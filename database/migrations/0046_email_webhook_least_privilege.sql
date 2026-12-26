-- Isolate Resend webhook persistence from the broad church application runtime role.
-- The dedicated roles are provisioned separately by a database administrator.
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
  v_inserted_id uuid;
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
    (provider_event_id, provider_message_id, event_type, occurred_at, link_host, matched_recipient_count)
  VALUES
    (p_provider_event_id, p_provider_message_id, p_event_type, p_occurred_at, p_link_host, v_matched)
  ON CONFLICT (provider_event_id) DO NOTHING
  RETURNING id INTO v_inserted_id;

  IF v_inserted_id IS NULL THEN
    RETURN QUERY SELECT true, v_matched;
    RETURN;
  END IF;

  UPDATE app.email_campaign_recipients AS r
  SET delivered_at = CASE WHEN p_event_type = 'email.delivered' THEN coalesce(r.delivered_at, p_occurred_at) ELSE r.delivered_at END,
      delivery_delayed_at = CASE WHEN p_event_type = 'email.delivery_delayed' THEN coalesce(r.delivery_delayed_at, p_occurred_at) ELSE r.delivery_delayed_at END,
      bounced_at = CASE WHEN p_event_type = 'email.bounced' THEN coalesce(r.bounced_at, p_occurred_at) ELSE r.bounced_at END,
      complained_at = CASE WHEN p_event_type = 'email.complained' THEN coalesce(r.complained_at, p_occurred_at) ELSE r.complained_at END,
      opened_at = CASE WHEN p_event_type = 'email.opened' THEN coalesce(r.opened_at, p_occurred_at) ELSE r.opened_at END,
      clicked_at = CASE WHEN p_event_type = 'email.clicked' THEN coalesce(r.clicked_at, p_occurred_at) ELSE r.clicked_at END,
      failed_at = CASE WHEN p_event_type = 'email.failed' THEN coalesce(r.failed_at, p_occurred_at) ELSE r.failed_at END,
      suppressed_at = CASE WHEN p_event_type = 'email.suppressed' OR p_suppression_reason IS NOT NULL THEN coalesce(r.suppressed_at, p_occurred_at) ELSE r.suppressed_at END,
      updated_at = now()
  WHERE r.provider_message_id = p_provider_message_id
    AND lower(r.recipient_email) = p_recipient_email
    AND p_event_type <> 'email.sent';

  IF p_suppression_reason IS NOT NULL AND v_matched > 0 THEN
    UPDATE app.members AS m
    SET email_delivery_suppressed_at = p_occurred_at,
        email_delivery_suppressed_email = p_recipient_email,
        email_delivery_suppression_reason = p_suppression_reason
    WHERE m.id = ANY(v_member_ids);

    FOR v_member_id IN SELECT DISTINCT unnest(v_member_ids)
    LOOP
      INSERT INTO app.audit_log(actor_user_id, action, resource, resource_id, metadata)
      VALUES (
        NULL, 'member.email_delivery_suppressed', 'member', v_member_id::text,
        jsonb_build_object('provider','resend','reason',p_suppression_reason,
          'providerMessageId',p_provider_message_id,'providerEventId',p_provider_event_id)
      );
    END LOOP;
  END IF;

  IF p_revoke_consent AND v_matched > 0 THEN
    FOR v_member_id IN
      UPDATE app.members AS m
      SET email_communications_consent = false,
          email_consent_at = NULL,
          email_consent_source = 'resend_complaint'
      WHERE m.id = ANY(v_member_ids)
        AND m.email_communications_consent = true
      RETURNING m.id
    LOOP
      INSERT INTO app.audit_log(actor_user_id, action, resource, resource_id, metadata)
      VALUES (
        NULL, 'member.email_consent_revoked_by_complaint', 'member', v_member_id::text,
        jsonb_build_object('provider','resend','providerMessageId',p_provider_message_id,
          'providerEventId',p_provider_event_id)
      );
    END LOOP;
  END IF;

  RETURN QUERY SELECT false, v_matched;
END;
$function$;

ALTER FUNCTION app.persist_resend_campaign_event(text,text,text,timestamptz,text,text,text,boolean) OWNER TO fpct_local_migrator;
REVOKE ALL ON FUNCTION app.persist_resend_campaign_event(text,text,text,timestamptz,text,text,text,boolean) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fpct_email_webhook') THEN
    GRANT USAGE ON SCHEMA app TO fpct_email_webhook;
    GRANT EXECUTE ON FUNCTION app.persist_resend_campaign_event(text,text,text,timestamptz,text,text,text,boolean) TO fpct_email_webhook;
  END IF;
END $$;

COMMENT ON FUNCTION app.persist_resend_campaign_event(text,text,text,timestamptz,text,text,text,boolean)
IS 'Narrow SECURITY DEFINER entry point for verified Resend webhook events. Webhook login receives EXECUTE only; table access remains private to the function owner.';
