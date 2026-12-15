-- Phase 03 follow-up: campaign tables must be available to the least-privilege runtime role.
GRANT SELECT, INSERT, UPDATE ON app.email_campaigns TO fpct_local_app;
GRANT SELECT, INSERT, UPDATE ON app.email_campaign_recipients TO fpct_local_app;