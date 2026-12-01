BEGIN;

-- Migration 037 originally restricted staging run metadata to 1,960 rows.
-- The approved 2,080-product workbook is also read-only staging data.
-- Preserve the existing 1,960 profile while allowing the new approved profile.
ALTER TABLE dtone_master_reconciliation_runs
  DROP CONSTRAINT IF EXISTS dtone_master_reconciliation_runs_total_products_check;

ALTER TABLE dtone_master_reconciliation_runs
  ADD CONSTRAINT dtone_master_reconciliation_runs_total_products_check
  CHECK (total_products IN (1960, 2080));

COMMIT;
