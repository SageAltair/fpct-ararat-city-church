-- Better Auth's shared PostgreSQL rate-limit storage for serverless deployments.
-- 0040 is already used by email campaign tracking; this uniquely numbered migration
-- ensures the auth rate-limit table is registered and applied in every environment.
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
