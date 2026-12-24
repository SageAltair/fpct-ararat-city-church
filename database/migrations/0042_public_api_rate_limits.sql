-- Shared abuse controls for anonymous public registration endpoints.
-- Identifiers are HMAC digests; raw IP addresses, emails and phone numbers are never stored.
CREATE TABLE IF NOT EXISTS public.public_api_rate_limits (
  key text PRIMARY KEY CHECK (length(key) = 64),
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL CHECK (request_count >= 1),
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS public_api_rate_limits_expiry_idx
  ON public.public_api_rate_limits (expires_at);

-- Match the staging database's RLS-by-default posture; only server runtime roles may use counters.
ALTER TABLE public.public_api_rate_limits ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fpct_local_app')
     AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = (SELECT n.nspname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.oid = 'public.public_api_rate_limits'::regclass) AND tablename = 'public_api_rate_limits' AND policyname = 'public_api_rate_limits_local_app') THEN
    EXECUTE 'CREATE POLICY public_api_rate_limits_local_app ON public.public_api_rate_limits TO fpct_local_app USING (true) WITH CHECK (true)';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fpct_staging_runtime')
     AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = (SELECT n.nspname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.oid = 'public.public_api_rate_limits'::regclass) AND tablename = 'public_api_rate_limits' AND policyname = 'public_api_rate_limits_staging_runtime') THEN
    EXECUTE 'CREATE POLICY public_api_rate_limits_staging_runtime ON public.public_api_rate_limits TO fpct_staging_runtime USING (true) WITH CHECK (true)';
  END IF;
END $$;

COMMENT ON TABLE public.public_api_rate_limits IS
  'Short-lived shared abuse counters for anonymous public APIs. Keys are HMAC-SHA256 digests; no raw client or contact identifiers are stored.';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fpct_local_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.public_api_rate_limits TO fpct_local_app;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fpct_staging_runtime') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.public_api_rate_limits TO fpct_staging_runtime;
  END IF;
END $$;
