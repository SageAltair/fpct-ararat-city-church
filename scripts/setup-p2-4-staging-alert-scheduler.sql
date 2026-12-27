-- STAGING ONLY. Do not apply this script to production.
-- Requires the two credentials to be provisioned in Supabase Vault:
--   fpct_p24_staging_cron_bearer
--   fpct_p24_staging_vercel_bypass
-- Vercel preview protection and the endpoint's bearer authentication remain enabled.

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA net;

DO $$
DECLARE
  missing_secrets text[];
BEGIN
  SELECT array_agg(required.name)
    INTO missing_secrets
  FROM (VALUES
    ('fpct_p24_staging_cron_bearer'),
    ('fpct_p24_staging_vercel_bypass')
  ) AS required(name)
  WHERE NOT EXISTS (
    SELECT 1
    FROM vault.decrypted_secrets AS stored
    WHERE stored.name = required.name
      AND stored.decrypted_secret IS NOT NULL
      AND length(stored.decrypted_secret) > 0
  );

  IF missing_secrets IS NOT NULL THEN
    RAISE EXCEPTION 'Missing required staging scheduler secrets in Supabase Vault: %',
      array_to_string(missing_secrets, ', ');
  END IF;
END
$$;

SELECT cron.schedule(
  'fpct-p24-operational-alert-dispatch',
  '*/5 * * * *',
  $job$
    SELECT net.http_post(
      url := 'https://fpct-ararat-city-church-git-staging-task-18-email-248cfa-fpct1.vercel.app/api/cron/operational-alerts',
      body := '{}'::jsonb,
      headers := jsonb_build_object(
        'Authorization',
        'Bearer ' || (
          SELECT decrypted_secret
          FROM vault.decrypted_secrets
          WHERE name = 'fpct_p24_staging_cron_bearer'
        ),
        'x-vercel-protection-bypass',
        (
          SELECT decrypted_secret
          FROM vault.decrypted_secrets
          WHERE name = 'fpct_p24_staging_vercel_bypass'
        )
      ),
      timeout_milliseconds := 55000
    );
  $job$
);
