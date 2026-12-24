-- Enforce the expense maker-checker-payer separation at the database boundary.
-- Existing approved_by <> submitted_by is already enforced by migration 0009.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM app.expenses
    WHERE paid_by IS NOT NULL
      AND (approved_by IS NULL OR paid_by = submitted_by OR paid_by = approved_by)
  ) THEN
    RAISE EXCEPTION 'Expense separation-of-duties reconciliation required: paid_by must differ from submitter and approver.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'app.expenses'::regclass
      AND conname = 'expenses_paid_by_not_submitter'
  ) THEN
    ALTER TABLE app.expenses
      ADD CONSTRAINT expenses_paid_by_not_submitter
      CHECK (paid_by IS NULL OR paid_by <> submitted_by);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'app.expenses'::regclass
      AND conname = 'expenses_paid_by_not_approver'
  ) THEN
    ALTER TABLE app.expenses
      ADD CONSTRAINT expenses_paid_by_not_approver
      CHECK (paid_by IS NULL OR (approved_by IS NOT NULL AND paid_by <> approved_by));
  END IF;
END $$;
