CREATE TABLE IF NOT EXISTS app.web_engagement_events (
 id bigserial PRIMARY KEY,
 event_type text NOT NULL CHECK (event_type IN ('page_view','click','resource_view','download')),
 page_path text NOT NULL CHECK (left(page_path,1)='/' AND length(page_path)<=300),
 target_path text CHECK (target_path IS NULL OR length(target_path)<=500),
 visitor_hash char(64) NOT NULL CHECK (visitor_hash ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS web_engagement_events_created_at_idx ON app.web_engagement_events(created_at DESC);
CREATE INDEX IF NOT EXISTS web_engagement_events_type_created_idx ON app.web_engagement_events(event_type,created_at DESC);
CREATE INDEX IF NOT EXISTS web_engagement_events_path_created_idx ON app.web_engagement_events(page_path,created_at DESC);
CREATE INDEX IF NOT EXISTS web_engagement_events_visitor_created_idx ON app.web_engagement_events(visitor_hash,created_at DESC);
COMMENT ON TABLE app.web_engagement_events IS 'Anonymous first-party analytics. Stores a server-hashed random visitor token; never stores IP, user agent, query strings or form content.';
GRANT SELECT, INSERT, DELETE ON app.web_engagement_events TO fpct_local_app;
GRANT USAGE, SELECT ON SEQUENCE app.web_engagement_events_id_seq TO fpct_local_app;
