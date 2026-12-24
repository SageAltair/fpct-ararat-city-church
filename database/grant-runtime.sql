-- Run as fpct_local_migrator after Better Auth and church migration 0040 are applied.
GRANT USAGE ON SCHEMA public TO fpct_local_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."user", public.session, public.account, public.verification, public."rateLimit" TO fpct_local_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO fpct_local_app;
ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO fpct_local_app;
ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO fpct_local_app;

GRANT USAGE ON SCHEMA app TO fpct_local_app;
GRANT SELECT, INSERT, UPDATE ON app.member_profiles TO fpct_local_app;
GRANT SELECT, INSERT ON app.audit_log TO fpct_local_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON app.members TO fpct_local_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA app TO fpct_local_app;
ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator IN SCHEMA app
  GRANT SELECT, INSERT, UPDATE ON TABLES TO fpct_local_app;
ALTER DEFAULT PRIVILEGES FOR ROLE fpct_local_migrator IN SCHEMA app
  GRANT USAGE, SELECT ON SEQUENCES TO fpct_local_app;
REVOKE UPDATE ON app.visitor_follow_ups, app.pastoral_case_notes, app.web_engagement_events FROM fpct_local_app;
