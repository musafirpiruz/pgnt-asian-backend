'use strict';

function requireNonNegativeInteger(value, fieldName) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0) {
    throw new Error(`Invalid ${fieldName}.`);
  }
  return number;
}

function requirePositiveInteger(value, fieldName) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number <= 0) {
    throw new Error(`Invalid ${fieldName}.`);
  }
  return number;
}

function formatEuro(cents) {
  return `€${(cents / 100).toFixed(2)}`;
}

// Return the smallest EUR-cent charge that covers DT One wholesale,
// the configured PGNT fee, and the estimated Stripe fee on the full charge.
function calculateFinalPrice(product, pricing) {
  const retailPriceCents = requirePositiveInteger(
    product.priceCents,
    'verified DT One retail reference price in EUR cents'
  );
  const wholesaleCostCents = requirePositiveInteger(
    product.wholesalePriceCents,
    'DT One wholesale price in EUR cents'
  );
  if (retailPriceCents < wholesaleCostCents) {
    throw new Error('DT One Retail price is below the verified Wholesale cost.');
  }

  const appFeeCents = requireNonNegativeInteger(pricing.appFeeCents ?? pricing.feeCents, 'PGNT app fee');
  const operatorFeeCents = requireNonNegativeInteger(pricing.operatorFeeCents ?? 0, 'operator surcharge');
  const feeCents = appFeeCents + operatorFeeCents;
  if (!Number.isSafeInteger(feeCents)) throw new Error('Configured fees exceed the supported EUR-cent range.');
  const bonusPercent = Number(pricing.bonusPercent);
  if (!Number.isFinite(bonusPercent) || bonusPercent < 0 || bonusPercent > 100) {
    throw new Error('Invalid bonus percentage.');
  }

  const stripeFeePercent = Number(pricing.stripeFeePercent);
  if (!Number.isFinite(stripeFeePercent) || stripeFeePercent < 0 || stripeFeePercent >= 100) {
    throw new Error('Invalid Stripe fee percentage.');
  }
  const stripeFixedFeeCents = requireNonNegativeInteger(
    pricing.stripeFixedFeeCents,
    'Stripe fixed fee'
  );

  const requiredNetCents = wholesaleCostCents + feeCents;
  if (!Number.isSafeInteger(requiredNetCents)) {
    throw new Error('Pricing total exceeds the supported EUR-cent range.');
  }
  const stripeFeeFor = (chargeCents) =>
    Math.ceil(chargeCents * stripeFeePercent / 100) + stripeFixedFeeCents;
  const coversRequiredNet = (chargeCents) =>
    chargeCents - stripeFeeFor(chargeCents) >= requiredNetCents;

  // Stripe's minimum one-time EUR card charge is 50 cents. Find the minimum
  // integer-cent charge after accounting for Stripe's percentage and fixed fee.
  let low = 50;
  let high = Math.max(low, requiredNetCents + stripeFixedFeeCents + 100);
  while (!coversRequiredNet(high)) {
    if (high > Number.MAX_SAFE_INTEGER / 2) {
      throw new Error('Calculated customer price exceeds the supported range.');
    }
    high *= 2;
  }
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (coversRequiredNet(middle)) high = middle;
    else low = middle + 1;
  }

  const finalPriceCents = low;
  const estimatedStripeFeeCents = stripeFeeFor(finalPriceCents);
  const netAfterWholesaleAndStripeCents =
    finalPriceCents - wholesaleCostCents - estimatedStripeFeeCents;
  const remainingProjectMarginCents =
    netAfterWholesaleAndStripeCents - feeCents;
  if (remainingProjectMarginCents < 0) {
    throw new Error('Calculated price does not cover wholesale, Stripe, and PGNT fees.');
  }

  const basePriceCents = wholesaleCostCents;
  return {
    currency: 'EUR',
    basePriceCents,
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
    finalPriceCents,
    bonusPercent,
    formattedBasePrice: formatEuro(basePriceCents),
    formattedFee: formatEuro(feeCents),
    formattedAppFee: formatEuro(appFeeCents),
    formattedFinalPrice: formatEuro(finalPriceCents),
  };
}

module.exports = { calculateFinalPrice };
