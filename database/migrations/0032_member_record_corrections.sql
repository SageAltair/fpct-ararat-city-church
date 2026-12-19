-- Add a private, auditable path for members to request corrections to protected identity records.
ALTER TABLE app.service_requests
  DROP CONSTRAINT IF EXISTS service_requests_request_type_check;

ALTER TABLE app.service_requests
  ADD CONSTRAINT service_requests_request_type_check
  CHECK (request_type IN (
    'baptism','child_dedication','wedding','membership_certificate',
    'membership_letter','counselling','pastoral_visit','benevolence',
    'ministry_join','membership_correction','other'
  ));

COMMENT ON CONSTRAINT service_requests_request_type_check ON app.service_requests
  IS 'Supported member service requests, including confidential official membership record correction requests.';
