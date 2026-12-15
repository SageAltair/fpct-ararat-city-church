CREATE SEQUENCE IF NOT EXISTS app.giving_number_seq START 1;
CREATE SEQUENCE IF NOT EXISTS app.expense_number_seq START 1;

CREATE TABLE IF NOT EXISTS app.giving_funds (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 fund_code text NOT NULL UNIQUE,
 name text NOT NULL UNIQUE CHECK(char_length(trim(name)) BETWEEN 2 AND 100),
 description text,
 is_active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO app.giving_funds(fund_code,name,description) VALUES
 ('GENERAL','General Giving','General church operations and ministry'),
 ('TITHES','Tithes','Tithes designated to the church'),
 ('OFFERINGS','Offerings','General worship offerings'),
 ('MISSIONS','Missions','Mission and outreach work'),
 ('BUILDING','Building Fund','Church building and facilities'),
 ('BENEVOLENCE','Benevolence','Care and assistance for people in need')
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS app.giving_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 giving_number text NOT NULL UNIQUE DEFAULT ('ACC-GV-'||lpad(nextval('app.giving_number_seq')::text,7,'0')),
 fund_id uuid NOT NULL REFERENCES app.giving_funds(id) ON DELETE RESTRICT,
 member_id uuid REFERENCES app.members(id) ON DELETE SET NULL,
 donor_name text,
 amount numeric(14,2) NOT NULL CHECK(amount>0),
 currency char(3) NOT NULL DEFAULT 'TZS' CHECK(currency ~ '^[A-Z]{3}$'),
 payment_method text NOT NULL CHECK(payment_method IN ('cash','bank_transfer','mobile_money','cheque','other')),
 payment_status text NOT NULL DEFAULT 'recorded' CHECK(payment_status IN ('recorded','pending_verification','verified','rejected','reversed')),
 payment_reference text,
 received_on date NOT NULL DEFAULT current_date,
 notes text,
 reversal_of uuid REFERENCES app.giving_records(id) ON DELETE RESTRICT,
 recorded_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 verified_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 verified_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(reversal_of IS NULL OR reversal_of<>id),
 CHECK(donor_name IS NULL OR char_length(trim(donor_name))<=160)
);
CREATE UNIQUE INDEX IF NOT EXISTS giving_one_reversal_idx ON app.giving_records(reversal_of) WHERE reversal_of IS NOT NULL;
CREATE INDEX IF NOT EXISTS giving_date_idx ON app.giving_records(received_on DESC,created_at DESC);
CREATE INDEX IF NOT EXISTS giving_fund_idx ON app.giving_records(fund_id,received_on DESC);
CREATE INDEX IF NOT EXISTS giving_member_idx ON app.giving_records(member_id,received_on DESC) WHERE member_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS app.expense_categories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 category_code text NOT NULL UNIQUE,
 name text NOT NULL UNIQUE CHECK(char_length(trim(name)) BETWEEN 2 AND 100),
 is_active boolean NOT NULL DEFAULT true
);
INSERT INTO app.expense_categories(category_code,name) VALUES
 ('UTILITIES','Utilities'),('MINISTRY','Ministry Activities'),('FACILITIES','Facilities and Maintenance'),
 ('TRANSPORT','Transport'),('ADMIN','Administration'),('BENEVOLENCE','Benevolence and Care'),
 ('EQUIPMENT','Equipment'),('EVENTS','Events'),('OTHER','Other')
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS app.expenses (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 expense_number text NOT NULL UNIQUE DEFAULT ('ACC-EX-'||lpad(nextval('app.expense_number_seq')::text,7,'0')),
 category_id uuid NOT NULL REFERENCES app.expense_categories(id) ON DELETE RESTRICT,
 title text NOT NULL CHECK(char_length(trim(title)) BETWEEN 3 AND 180),
 description text,
 vendor_name text,
 amount numeric(14,2) NOT NULL CHECK(amount>0),
 currency char(3) NOT NULL DEFAULT 'TZS' CHECK(currency ~ '^[A-Z]{3}$'),
 incurred_on date NOT NULL DEFAULT current_date,
 receipt_reference text,
 receipt_url text,
 payment_method text CHECK(payment_method IS NULL OR payment_method IN ('cash','bank_transfer','mobile_money','cheque','other')),
 status text NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','approved','rejected','paid','void')),
 submitted_by text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
 approved_by text REFERENCES public."user"(id) ON DELETE RESTRICT,
 approved_at timestamptz,
 approval_note text,
 paid_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 paid_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(approved_by IS NULL OR approved_by<>submitted_by)
);
CREATE INDEX IF NOT EXISTS expenses_date_idx ON app.expenses(incurred_on DESC,created_at DESC);
CREATE INDEX IF NOT EXISTS expenses_status_idx ON app.expenses(status,created_at DESC);
CREATE INDEX IF NOT EXISTS expenses_category_idx ON app.expenses(category_id,incurred_on DESC);
DROP TRIGGER IF EXISTS expenses_set_updated_at ON app.expenses;
CREATE TRIGGER expenses_set_updated_at BEFORE UPDATE ON app.expenses FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

COMMENT ON TABLE app.giving_records IS 'Church giving records. Reversals are new linked records; original contributions are retained.';
COMMENT ON TABLE app.expenses IS 'Church expenses with maker-checker approval and payment audit fields.';
