CREATE SCHEMA IF NOT EXISTS app;

CREATE TABLE IF NOT EXISTS app.member_profiles (
  user_id text PRIMARY KEY REFERENCES public."user"(id) ON DELETE CASCADE,
  phone_number text,
  member_number text UNIQUE,
  preferred_locale text NOT NULL DEFAULT 'sw'
    CHECK (preferred_locale IN ('sw', 'en')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id text REFERENCES public."user"(id) ON DELETE SET NULL,
  action text NOT NULL,
  resource text NOT NULL,
  resource_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_address inet,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_log_actor_created_idx
  ON app.audit_log (actor_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_resource_created_idx
  ON app.audit_log (resource, resource_id, created_at DESC);

COMMENT ON TABLE app.member_profiles IS
  'Church-specific profile fields linked to Better Auth identities.';
COMMENT ON TABLE app.audit_log IS
  'Append-only record of security-sensitive and administrative actions.';
