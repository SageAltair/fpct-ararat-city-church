-- Shared Better Auth rate-limit counters for multi-instance/serverless deployments.
-- Keys are short-lived operational data and are automatically expired by Better Auth.
CREATE TABLE IF NOT EXISTS public."rateLimit" (
  id text PRIMARY KEY,
  key text NOT NULL UNIQUE,
  count integer NOT NULL,
  "lastRequest" bigint NOT NULL DEFAULT ((extract(epoch FROM clock_timestamp()) * 1000)::bigint)
);

CREATE INDEX IF NOT EXISTS rate_limit_last_request_idx
  ON public."rateLimit" ("lastRequest");

COMMENT ON TABLE public."rateLimit" IS
  'Better Auth shared rate-limit counters. Contains transient request keys; expired entries are cleaned by Better Auth.';
