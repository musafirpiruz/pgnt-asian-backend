-- Preserve authoritative DT One product identity and limit the customer catalog
-- to verified Mobile/Airtime and Mobile/Data offerings. Existing rows remain inactive.
BEGIN;

ALTER TABLE product_catalog
  ADD COLUMN IF NOT EXISTS product_name TEXT,
  ADD COLUMN IF NOT EXISTS product_description TEXT,
  ADD COLUMN IF NOT EXISTS service_id INTEGER,
  ADD COLUMN IF NOT EXISTS service_name VARCHAR(80),
  ADD COLUMN IF NOT EXISTS subservice_id INTEGER,
  ADD COLUMN IF NOT EXISTS subservice_name VARCHAR(80),
  ADD COLUMN IF NOT EXISTS product_type VARCHAR(40),
  ADD COLUMN IF NOT EXISTS customer_category VARCHAR(20),
  ADD COLUMN IF NOT EXISTS product_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS benefit_types JSONB NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'product_catalog'::regclass
      AND conname = 'product_catalog_mobile_product_type_check'
  ) THEN
    ALTER TABLE product_catalog
      ADD CONSTRAINT product_catalog_mobile_product_type_check
      CHECK (product_type IS NULL OR product_type IN (
        'FIXED_VALUE_RECHARGE','RANGED_VALUE_RECHARGE'
      )) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'product_catalog'::regclass
      AND conname = 'product_catalog_customer_category_check'
  ) THEN
    ALTER TABLE product_catalog
      ADD CONSTRAINT product_catalog_customer_category_check
      CHECK (customer_category IS NULL OR customer_category IN ('AIRTIME','INTERNET')) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'product_catalog'::regclass
      AND conname = 'product_catalog_product_tags_array_check'
  ) THEN
    ALTER TABLE product_catalog
      ADD CONSTRAINT product_catalog_product_tags_array_check
      CHECK (jsonb_typeof(product_tags) = 'array') NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'product_catalog'::regclass
      AND conname = 'product_catalog_benefit_types_array_check'
  ) THEN
    ALTER TABLE product_catalog
      ADD CONSTRAINT product_catalog_benefit_types_array_check
      CHECK (jsonb_typeof(benefit_types) = 'array') NOT VALID;
  END IF;
END $$;

ALTER TABLE product_catalog
  VALIDATE CONSTRAINT product_catalog_mobile_product_type_check;
ALTER TABLE product_catalog
  VALIDATE CONSTRAINT product_catalog_customer_category_check;
ALTER TABLE product_catalog
  VALIDATE CONSTRAINT product_catalog_product_tags_array_check;
ALTER TABLE product_catalog
  VALIDATE CONSTRAINT product_catalog_benefit_types_array_check;

CREATE INDEX IF NOT EXISTS idx_product_catalog_customer_service
  ON product_catalog(country, customer_category, active);
CREATE INDEX IF NOT EXISTS idx_product_catalog_dtone_service
  ON product_catalog(service_id, subservice_id, product_type);

COMMIT;
