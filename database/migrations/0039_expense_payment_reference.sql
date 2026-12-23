ALTER TABLE app.expenses
  ADD COLUMN IF NOT EXISTS payment_reference text;

COMMENT ON COLUMN app.expenses.payment_reference IS
  'Reference supplied by the bank, mobile-money provider, cheque or other payment channel. Separate from the supplier receipt/voucher reference.';
