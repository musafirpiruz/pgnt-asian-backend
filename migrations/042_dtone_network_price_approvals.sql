BEGIN;

-- One explicit admin approval applies only to the same country/operator/service/subservice
-- within one completed DT One verification run. It never activates catalog products.
CREATE TABLE IF NOT EXISTS dtone_network_price_approvals (
  id BIGSERIAL PRIMARY KEY,
  run_id UUID NOT NULL REFERENCES dtone_master_reconciliation_runs(id) ON DELETE RESTRICT,
  country_code CHAR(2) NOT NULL CHECK (country_code IN ('AF','PK','IN','BD')),
  operator_key VARCHAR(160) NOT NULL,
  service_name VARCHAR(80) NOT NULL,
  subservice_name VARCHAR(80) NOT NULL DEFAULT '',
  sample_product_id TEXT NOT NULL,
  approved_product_count INTEGER NOT NULL CHECK (approved_product_count > 0),
  approved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (run_id, country_code, operator_key, service_name, subservice_name)
);

COMMENT ON TABLE dtone_network_price_approvals IS
  'Admin approval scopes for DT One price corrections, limited to one run and exact country/operator/service/subservice; never product activation.';

COMMIT;
