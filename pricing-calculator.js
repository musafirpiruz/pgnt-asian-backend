'use strict';

function requireNonNegativeInteger(value, fieldName) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0) throw new Error(`Invalid ${fieldName}.`);
  return number;
}

function requirePositiveInteger(value, fieldName) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number <= 0) throw new Error(`Invalid ${fieldName}.`);
  return number;
}

function formatEuro(cents) {
  return `€${(cents / 100).toFixed(2)}`;
}

// DT One Retail is the customer-facing charge. Wholesale, Stripe and PGNT fees
// must fit inside the provider's Retail-to-Wholesale margin; never gross up.
function calculateFinalPrice(product, pricing) {
  const retailPriceCents = requirePositiveInteger(product.priceCents, 'verified DT One retail price in EUR cents');
  const wholesaleCostCents = requirePositiveInteger(product.wholesalePriceCents, 'DT One wholesale price in EUR cents');
  if (retailPriceCents < wholesaleCostCents) {
    throw new Error('DT One Retail price is below the verified Wholesale cost.');
  }

  const appFeeCents = requireNonNegativeInteger(pricing.appFeeCents ?? pricing.feeCents, 'PGNT app fee');
  const operatorFeeCents = requireNonNegativeInteger(pricing.operatorFeeCents ?? 0, 'operator surcharge');
  const feeCents = appFeeCents + operatorFeeCents;
  if (!Number.isSafeInteger(feeCents)) throw new Error('Configured fees exceed the supported EUR-cent range.');

  const bonusPercent = Number(pricing.bonusPercent);
  if (!Number.isFinite(bonusPercent) || bonusPercent < 0 || bonusPercent > 100) throw new Error('Invalid bonus percentage.');
  const stripeFeePercent = Number(pricing.stripeFeePercent);
  if (!Number.isFinite(stripeFeePercent) || stripeFeePercent < 0 || stripeFeePercent >= 100) throw new Error('Invalid Stripe fee percentage.');
  const stripeFixedFeeCents = requireNonNegativeInteger(pricing.stripeFixedFeeCents, 'Stripe fixed fee');

  if (retailPriceCents < 50) {
    throw new Error('DT One Retail price is below Stripe’s €0.50 minimum EUR charge.');
  }
  const estimatedStripeFeeCents = Math.ceil(retailPriceCents * stripeFeePercent / 100) + stripeFixedFeeCents;
  const netAfterWholesaleAndStripeCents = retailPriceCents - wholesaleCostCents - estimatedStripeFeeCents;
  if (netAfterWholesaleAndStripeCents < feeCents) {
    throw new Error('DT One Retail price cannot cover DT One Wholesale, Stripe fees, and the configured PGNT fee.');
  }

  const remainingProjectMarginCents = netAfterWholesaleAndStripeCents - feeCents;
  return {
    currency: 'EUR',
    basePriceCents: retailPriceCents,
    retailPriceCents,
    wholesaleCostCents,
    feeCents,
    appFeeCents,
    operatorFeeCents,
    estimatedStripeFeeCents,
    netAfterWholesaleAndStripeCents,
    remainingProjectMarginCents,
    stripeFeePercent,
    stripeFixedFeeCents,
    finalPriceCents: retailPriceCents,
    bonusPercent,
    formattedBasePrice: formatEuro(retailPriceCents),
    formattedFee: formatEuro(feeCents),
    formattedAppFee: formatEuro(appFeeCents),
    formattedFinalPrice: formatEuro(retailPriceCents),
  };
}

module.exports = { calculateFinalPrice };
