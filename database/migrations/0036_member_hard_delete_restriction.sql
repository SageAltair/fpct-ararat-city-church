-- Prevent hard deletion of church member records at the database privilege layer.
-- Member removal is an archival workflow; the application does not issue DELETE
-- against app.members. Apply consistently to local and staging runtime roles.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fpct_local_app') THEN
    EXECUTE 'REVOKE DELETE ON TABLE app.members FROM fpct_local_app';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fpct_staging_runtime') THEN
    EXECUTE 'REVOKE DELETE ON TABLE app.members FROM fpct_staging_runtime';
  END IF;
END
$$;
