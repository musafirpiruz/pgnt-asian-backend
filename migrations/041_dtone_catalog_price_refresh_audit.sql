BEGIN;

-- Auditable record of provider-price refreshes. This does not activate products.
CREATE TABLE IF NOT EXISTS dtone_catalog_price_refresh_audit (
  id BIGSERIAL PRIMARY KEY,
  run_id UUID NOT NULL REFERENCES dtone_master_reconciliation_runs(id) ON DELETE RESTRICT,
  product_id TEXT NOT NULL,
  country_code CHAR(2) NOT NULL,
  product_catalog_id BIGINT NOT NULL,
  previous_retail_cents BIGINT,
  previous_wholesale_cents BIGINT,
  provider_retail_cents BIGINT NOT NULL CHECK (provider_retail_cents > 0),
  provider_wholesale_cents BIGINT NOT NULL CHECK (provider_wholesale_cents > 0),
  margin_status VARCHAR(24) NOT NULL CHECK (margin_status IN ('margin_ok','margin_blocked','unverified')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (run_id, product_id)
);

COMMENT ON TABLE dtone_catalog_price_refresh_audit IS
  'Auditable DT One Retail/Wholesale price corrections sourced only from completed provider-verification runs; product activation is never changed.';

COMMIT;
