'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateFinalPrice } = require('../pricing-calculator');
const pricing = { feeCents: 49, bonusPercent: 0, stripeFeePercent: 1.5, stripeFixedFeeCents: 25 };

test('uses DT One retail as final price and calculates Stripe fee on that charge', () => {
  const result = calculateFinalPrice({ priceCents: 300, wholesalePriceCents: 189 }, pricing);
  assert.equal(result.retailPriceCents, 300);
  assert.equal(result.wholesaleCostCents, 189);
  assert.equal(result.estimatedStripeFeeCents, 30);
  assert.equal(result.netAfterWholesaleAndStripeCents, 81);
  assert.equal(result.remainingProjectMarginCents, 32);
  assert.equal(result.finalPriceCents, 300);
  assert.equal(result.basePriceCents, 300);
});

test('blocks retail price when its margin cannot cover required fees; never grosses up', () => {
  assert.throws(
    () => calculateFinalPrice({ priceCents: 267, wholesalePriceCents: 189 }, pricing),
    /cannot cover DT One Wholesale, Stripe fees, and the configured PGNT fee/,
  );
  assert.throws(
    () => calculateFinalPrice({ priceCents: 300, wholesalePriceCents: 189 }, { ...pricing, appFeeCents: 49, operatorFeeCents: 40 }),
    /cannot cover DT One Wholesale, Stripe fees, and the configured PGNT fee/,
  );
});

test('blocks a provider record when DT One retail is below wholesale', () => {
  assert.throws(() => calculateFinalPrice({ priceCents: 188, wholesalePriceCents: 189 }, pricing), /below the verified Wholesale cost/);
});

test('keeps the fixed PGNT fee when Stripe percentage fee is zero', () => {
  const result = calculateFinalPrice(
    { priceCents: 300, wholesalePriceCents: 189 },
    { feeCents: 49, bonusPercent: 0, stripeFeePercent: 0, stripeFixedFeeCents: 0 },
  );
  assert.equal(result.finalPriceCents, 300);
  assert.equal(result.estimatedStripeFeeCents, 0);
});

test('respects Stripe minimum EUR card charge', () => {
  assert.throws(
    () => calculateFinalPrice({ priceCents: 49, wholesalePriceCents: 1 }, { feeCents: 0, bonusPercent: 0, stripeFeePercent: 0, stripeFixedFeeCents: 0 }),
    /below Stripe’s €0.50 minimum/,
  );
});

test('rejects missing retail or wholesale prices and invalid Stripe settings', () => {
  assert.throws(() => calculateFinalPrice({ wholesalePriceCents: 189 }, pricing), /retail price/);
  assert.throws(() => calculateFinalPrice({ priceCents: 268 }, pricing), /wholesale price/);
  assert.throws(() => calculateFinalPrice({ priceCents: 300, wholesalePriceCents: 189 }, { ...pricing, stripeFeePercent: 100 }), /Invalid Stripe fee percentage/);
});
