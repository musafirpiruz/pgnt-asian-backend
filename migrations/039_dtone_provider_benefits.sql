BEGIN;

-- Preserve the exact DT One benefit payload (DATA volume, validity and any
-- provider-specific conditions) for customer display and audit. Existing rows
-- remain unchanged and products remain inactive.
ALTER TABLE product_catalog
  ADD COLUMN IF NOT EXISTS provider_benefits JSONB NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'product_catalog_provider_benefits_array_check'
      AND conrelid = 'product_catalog'::regclass
  ) THEN
    ALTER TABLE product_catalog
      ADD CONSTRAINT product_catalog_provider_benefits_array_check
      CHECK (jsonb_typeof(provider_benefits) = 'array');
  END IF;
END $$;

COMMENT ON COLUMN product_catalog.provider_benefits IS
  'Exact DT One product benefits payload retained for verified Airtime/Data display; never used as customer-supplied checkout authority.';

COMMIT;
