-- Member-facing service requests and controlled church approval workflow.
CREATE TABLE IF NOT EXISTS app.service_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 request_number text NOT NULL UNIQUE DEFAULT ('ACC-SR-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
 member_id uuid NOT NULL REFERENCES app.members(id) ON DELETE RESTRICT,
 submitted_by text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
 request_type text NOT NULL CHECK(request_type IN ('baptism','child_dedication','wedding','membership_certificate','membership_letter','counselling','pastoral_visit','benevolence','ministry_join','other')),
 subject text NOT NULL CHECK(char_length(trim(subject)) BETWEEN 3 AND 160),
 details text NOT NULL CHECK(char_length(trim(details)) BETWEEN 10 AND 5000),
 preferred_date date,
 confidentiality text NOT NULL DEFAULT 'standard' CHECK(confidentiality IN ('standard','pastoral')),
 status text NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','under_review','approved','declined','completed','cancelled')),
 assigned_to text REFERENCES public."user"(id) ON DELETE SET NULL,
 decision_note text CHECK(decision_note IS NULL OR char_length(decision_note)<=2000),
 staff_note text CHECK(staff_note IS NULL OR char_length(staff_note)<=4000),
 reviewed_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 reviewed_at timestamptz,
 completed_at timestamptz,
 cancelled_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((status='completed' AND completed_at IS NOT NULL) OR status<>'completed'),
 CHECK((status='cancelled' AND cancelled_at IS NOT NULL) OR status<>'cancelled')
);
CREATE INDEX IF NOT EXISTS service_requests_member_idx ON app.service_requests(submitted_by,created_at DESC);
CREATE INDEX IF NOT EXISTS service_requests_queue_idx ON app.service_requests(status,created_at DESC);
CREATE INDEX IF NOT EXISTS service_requests_assigned_idx ON app.service_requests(assigned_to,status,created_at DESC);
DROP TRIGGER IF EXISTS service_requests_set_updated_at ON app.service_requests;
CREATE TRIGGER service_requests_set_updated_at BEFORE UPDATE ON app.service_requests FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
GRANT SELECT, INSERT, UPDATE ON app.service_requests TO fpct_local_app;
COMMENT ON TABLE app.service_requests IS 'Member-submitted church service requests with controlled review, assignment and notification workflow.';
