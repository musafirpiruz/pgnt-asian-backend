BEGIN;

-- Keep DT One's product-level validity separate from benefit amounts.
-- This preserves the provider's original quantity/unit without guessing.
ALTER TABLE product_catalog
  ADD COLUMN IF NOT EXISTS provider_validity JSONB;

COMMENT ON COLUMN product_catalog.provider_validity IS
  'Exact DT One product-level validity object, including quantity and unit.';

COMMIT;
