-- PGNT standard app fee normalization.
-- This migration is explicitly gated in migrate.js by
-- PGNT_APPLY_STANDARD_APP_FEE_49=true and is intended for approved
-- non-production environments first.
-- Only known legacy defaults (EUR 0.59 / EUR 0.79) are normalized.
-- Custom fee values, exchange rates, Stripe settings, products, and orders
-- are left unchanged.

BEGIN;

UPDATE pricing_settings
SET fee_eur_cents = 49,
    updated_at = NOW()
WHERE country IN ('AF', 'PK', 'IN', 'BD')
  AND fee_eur_cents IN (59, 79);

COMMIT;
