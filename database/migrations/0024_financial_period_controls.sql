-- Monthly cash reconciliation and immutable closed financial periods.
CREATE TABLE app.finance_period_closings (
  period_start date PRIMARY KEY CHECK (extract(day FROM period_start)=1),
  opening_cash numeric(14,2) NOT NULL CHECK (opening_cash >= 0),
  cash_giving numeric(14,2) NOT NULL CHECK (cash_giving >= 0),
  cash_expenses numeric(14,2) NOT NULL CHECK (cash_expenses >= 0),
  expected_cash numeric(14,2) NOT NULL,
  counted_cash numeric(14,2) NOT NULL CHECK (counted_cash >= 0),
  variance numeric(14,2) NOT NULL,
  notes text CHECK (notes IS NULL OR char_length(notes) <= 1000),
  status text NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared','closed')),
  prepared_by text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  prepared_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by text REFERENCES public."user"(id) ON DELETE RESTRICT,
  reviewed_at timestamptz,
  CHECK (expected_cash = opening_cash + cash_giving - cash_expenses),
  CHECK (variance = counted_cash - expected_cash),
  CHECK ((status='prepared' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR (status='closed' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND reviewed_by<>prepared_by))
);
CREATE INDEX finance_period_closings_status_idx ON app.finance_period_closings(status,period_start DESC);

CREATE OR REPLACE FUNCTION app.guard_closed_finance_period() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,app AS $$
DECLARE period_date date;
BEGIN
  IF TG_TABLE_NAME='giving_records' THEN
    IF TG_OP <> 'INSERT' THEN
      period_date := date_trunc('month',OLD.received_on)::date;
      PERFORM pg_advisory_xact_lock(hashtext('fpct-finance-period:'||period_date::text)::bigint);
      IF EXISTS (SELECT 1 FROM app.finance_period_closings WHERE period_start=period_date AND status='closed') THEN
        RAISE EXCEPTION 'FINANCE_PERIOD_CLOSED' USING ERRCODE='23514';
      END IF;
    END IF;
    IF TG_OP <> 'DELETE' THEN
      period_date := date_trunc('month',NEW.received_on)::date;
      PERFORM pg_advisory_xact_lock(hashtext('fpct-finance-period:'||period_date::text)::bigint);
      IF EXISTS (SELECT 1 FROM app.finance_period_closings WHERE period_start=period_date AND status='closed') THEN
        RAISE EXCEPTION 'FINANCE_PERIOD_CLOSED' USING ERRCODE='23514';
      END IF;
    END IF;
  ELSE
    IF TG_OP <> 'INSERT' AND OLD.status='paid' AND OLD.paid_at IS NOT NULL THEN
      period_date := date_trunc('month',OLD.paid_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date;
      PERFORM pg_advisory_xact_lock(hashtext('fpct-finance-period:'||period_date::text)::bigint);
      IF EXISTS (SELECT 1 FROM app.finance_period_closings WHERE period_start=period_date AND status='closed') THEN
        RAISE EXCEPTION 'FINANCE_PERIOD_CLOSED' USING ERRCODE='23514';
      END IF;
    END IF;
    IF TG_OP <> 'DELETE' AND NEW.status='paid' AND NEW.paid_at IS NOT NULL THEN
      period_date := date_trunc('month',NEW.paid_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date;
      PERFORM pg_advisory_xact_lock(hashtext('fpct-finance-period:'||period_date::text)::bigint);
      IF EXISTS (SELECT 1 FROM app.finance_period_closings WHERE period_start=period_date AND status='closed') THEN
        RAISE EXCEPTION 'FINANCE_PERIOD_CLOSED' USING ERRCODE='23514';
      END IF;
    END IF;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS giving_closed_period_guard ON app.giving_records;
CREATE TRIGGER giving_closed_period_guard BEFORE INSERT OR UPDATE OR DELETE ON app.giving_records
FOR EACH ROW EXECUTE FUNCTION app.guard_closed_finance_period();
DROP TRIGGER IF EXISTS expenses_closed_period_guard ON app.expenses;
CREATE TRIGGER expenses_closed_period_guard BEFORE INSERT OR UPDATE OR DELETE ON app.expenses
FOR EACH ROW EXECUTE FUNCTION app.guard_closed_finance_period();

CREATE OR REPLACE FUNCTION app.guard_finance_period_closing() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,app AS $$
BEGIN
  IF TG_OP='DELETE' AND OLD.status='closed' THEN RAISE EXCEPTION 'FINANCE_PERIOD_CLOSED' USING ERRCODE='23514'; END IF;
  IF TG_OP='UPDATE' AND OLD.status='closed' THEN RAISE EXCEPTION 'FINANCE_PERIOD_CLOSED' USING ERRCODE='23514'; END IF;
  IF TG_OP='UPDATE' AND NEW.period_start<>OLD.period_start THEN RAISE EXCEPTION 'FINANCE_PERIOD_KEY_IMMUTABLE' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS finance_period_closing_guard ON app.finance_period_closings;
CREATE TRIGGER finance_period_closing_guard BEFORE UPDATE OR DELETE ON app.finance_period_closings
FOR EACH ROW EXECUTE FUNCTION app.guard_finance_period_closing();

ALTER TABLE app.finance_period_closings ENABLE ROW LEVEL SECURITY;
CREATE POLICY fpct_server_runtime_access ON app.finance_period_closings FOR ALL TO fpct_local_app USING (true) WITH CHECK (true);
