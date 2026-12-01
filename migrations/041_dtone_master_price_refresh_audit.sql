BEGIN;

CREATE TABLE IF NOT EXISTS dtone_master_price_refresh_batches (
  run_id UUID PRIMARY KEY
    REFERENCES dtone_master_reconciliation_runs(id) ON DELETE RESTRICT,
  source_sha256 CHAR(64) NOT NULL,
  total_products INTEGER NOT NULL CHECK (total_products >= 0),
  updated_products INTEGER NOT NULL CHECK (updated_products >= 0),
  unchanged_products INTEGER NOT NULL CHECK (unchanged_products >= 0),
  skipped_missing_provider INTEGER NOT NULL CHECK (skipped_missing_provider >= 0),
  skipped_range_or_unsupported INTEGER NOT NULL CHECK (skipped_range_or_unsupported >= 0),
  skipped_not_in_catalog INTEGER NOT NULL CHECK (skipped_not_in_catalog >= 0),
  skipped_active INTEGER NOT NULL CHECK (skipped_active >= 0),
  skipped_identity_or_price INTEGER NOT NULL CHECK (skipped_identity_or_price >= 0),
  skipped_concurrent_change INTEGER NOT NULL DEFAULT 0 CHECK (skipped_concurrent_change >= 0),
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dtone_master_price_refresh_items (
  run_id UUID NOT NULL
    REFERENCES dtone_master_price_refresh_batches(run_id) ON DELETE RESTRICT,
  product_id TEXT NOT NULL CHECK (product_id ~ '^[0-9]+$'),
  catalog_id BIGINT,
  action TEXT NOT NULL CHECK (action IN (
    'UPDATED', 'UNCHANGED', 'MISSING_AT_PROVIDER', 'UNSUPPORTED_RANGE_OR_TYPE',
    'NOT_IN_CATALOG', 'ACTIVE_REQUIRES_REVIEW', 'IDENTITY_OR_PRICE_MISMATCH',
    'CONCURRENT_CHANGE'
  )),
  previous_retail_cents INTEGER,
  previous_wholesale_cents INTEGER,
  provider_retail_cents INTEGER,
  provider_wholesale_cents INTEGER,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (run_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_dtone_master_price_refresh_items_action
  ON dtone_master_price_refresh_items (run_id, action);

COMMENT ON TABLE dtone_master_price_refresh_batches IS
  'Audited admin-approved DT One provider price refreshes. Does not activate products or create payments/top-ups.';
COMMENT ON TABLE dtone_master_price_refresh_items IS
  'Per-product before/after price audit for DT One refreshes, including skipped records and reasons.';

COMMIT;
