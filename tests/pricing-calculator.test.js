'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateFinalPrice } = require('../pricing-calculator');
const pricing = { feeCents: 49, bonusPercent: 0, stripeFeePercent: 1.5, stripeFixedFeeCents: 25 };

test('DT One retail is the final customer charge when its margin covers fees', () => {
  const quote = calculateFinalPrice({ priceCents: 300, wholesalePriceCents: 189 }, pricing);
  assert.equal(quote.retailPriceCents, 300);
  assert.equal(quote.finalPriceCents, 300);
  assert.equal(quote.basePriceCents, 300);
  assert.equal(quote.wholesaleCostCents, 189);
  assert.equal(quote.estimatedStripeFeeCents, 30);
  assert.equal(quote.netAfterWholesaleAndStripeCents, 81);
  assert.equal(quote.remainingProjectMarginCents, 32);
});

test('does not gross up retail when the provider margin is insufficient', () => {
  assert.throws(
    () => calculateFinalPrice({ priceCents: 210, wholesalePriceCents: 189 }, pricing),
    /cannot cover DT One Wholesale, Stripe fees, and the configured PGNT fee/,
  );
});

test('retail remains the charge even when its margin is larger', () => {
  const quote = calculateFinalPrice({ priceCents: 350, wholesalePriceCents: 189 }, pricing);
  assert.equal(quote.finalPriceCents, 350);
});

test('Stripe fee rounding is conservative and zero-percent Stripe pricing is supported', () => {
  const quote = calculateFinalPrice(
    { priceCents: 300, wholesalePriceCents: 200 },
    { feeCents: 49, bonusPercent: 0, stripeFeePercent: 0, stripeFixedFeeCents: 25 },
  );
  assert.equal(quote.finalPriceCents, 300);
  assert.equal(quote.estimatedStripeFeeCents, 25);
  assert.equal(quote.remainingProjectMarginCents, 26);
});

test('keeps the fixed €0.49 PGNT app fee and adds operator surcharge separately', () => {
  const quote = calculateFinalPrice({ priceCents: 300, wholesalePriceCents: 189 }, {
    ...pricing, appFeeCents: 49, operatorFeeCents: 10, feeCents: 59,
  });
  assert.equal(quote.appFeeCents, 49);
  assert.equal(quote.operatorFeeCents, 10);
  assert.equal(quote.feeCents, 59);
  assert.equal(quote.formattedAppFee, '€0.49');
  assert.equal(quote.remainingProjectMarginCents, 22);
});

test('rejects inconsistent provider prices, below-minimum charges and invalid Stripe settings', () => {
  assert.throws(() => calculateFinalPrice({ priceCents: 180, wholesalePriceCents: 189 }, pricing), /below the verified Wholesale cost/);
  assert.throws(() => calculateFinalPrice({ priceCents: 49, wholesalePriceCents: 1 }, { ...pricing, feeCents: 0 }), /below Stripe’s €0.50 minimum/);
  assert.throws(() => calculateFinalPrice({ priceCents: 300, wholesalePriceCents: 189 }, { ...pricing, stripeFeePercent: 100 }), /Invalid Stripe fee percentage/);
});
