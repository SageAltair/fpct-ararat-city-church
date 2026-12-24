-- Runtime writes to append-only histories are inserts, never edits.
REVOKE UPDATE ON app.visitor_follow_ups, app.pastoral_case_notes, app.web_engagement_events
  FROM fpct_local_app;
