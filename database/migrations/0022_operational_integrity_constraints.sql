-- Enforce cross-field invariants that application validation alone cannot guarantee.
-- Existing rows are validated before the migration completes.

ALTER TABLE app.attendance_records
  ADD CONSTRAINT attendance_records_exactly_one_attendee
  CHECK (num_nonnulls(member_id, visitor_id, attendee_name) = 1) NOT VALID;
ALTER TABLE app.attendance_records
  VALIDATE CONSTRAINT attendance_records_exactly_one_attendee;

ALTER TABLE app.visitors
  ADD CONSTRAINT visitors_conversion_requires_member_link
  CHECK ((status = 'converted') = (converted_member_id IS NOT NULL)) NOT VALID;
ALTER TABLE app.visitors
  VALIDATE CONSTRAINT visitors_conversion_requires_member_link;

ALTER TABLE app.expenses
  ADD CONSTRAINT expenses_approval_state_consistent
  CHECK (status NOT IN ('approved', 'rejected', 'paid') OR (approved_by IS NOT NULL AND approved_at IS NOT NULL)) NOT VALID;
ALTER TABLE app.expenses
  VALIDATE CONSTRAINT expenses_approval_state_consistent;
ALTER TABLE app.expenses
  ADD CONSTRAINT expenses_paid_state_consistent
  CHECK (status <> 'paid' OR (paid_by IS NOT NULL AND paid_at IS NOT NULL AND payment_method IS NOT NULL)) NOT VALID;
ALTER TABLE app.expenses
  VALIDATE CONSTRAINT expenses_paid_state_consistent;

ALTER TABLE app.giving_records
  ADD CONSTRAINT giving_verification_state_consistent
  CHECK (payment_status NOT IN ('verified', 'rejected') OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)) NOT VALID;
ALTER TABLE app.giving_records
  VALIDATE CONSTRAINT giving_verification_state_consistent;
