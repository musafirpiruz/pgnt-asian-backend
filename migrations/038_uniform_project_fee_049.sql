BEGIN;

-- Normalize existing supported-country settings to the approved fixed fee.
-- Exchange rates, Stripe settings, bonuses, products and transaction data
-- are intentionally left unchanged.
UPDATE pricing_settings
SET fee_eur_cents = 49,
    updated_at = NOW()
WHERE country IN ('AF', 'PK', 'IN', 'BD')
  AND fee_eur_cents <> 49;

-- Prevent future writes from changing the fixed project fee in supported countries.
ALTER TABLE pricing_settings
  DROP CONSTRAINT IF EXISTS pricing_settings_uniform_project_fee_049;

ALTER TABLE pricing_settings
  ADD CONSTRAINT pricing_settings_uniform_project_fee_049
  CHECK (
    country NOT IN ('AF', 'PK', 'IN', 'BD')
    OR fee_eur_cents = 49
  );

COMMENT ON CONSTRAINT pricing_settings_uniform_project_fee_049
  ON pricing_settings IS
  'PGNT ASIAN TOPUP project fee is fixed at EUR 0.49 for AF, PK, IN and BD.';

COMMIT;
