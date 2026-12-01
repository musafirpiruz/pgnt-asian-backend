'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateFinalPrice } = require('../pricing-calculator');

const product = { priceCents: 268, wholesalePriceCents: 189 };
const pricing = {
  feeCents: 49, bonusPercent: 0,
  stripeFeePercent: 1.5, stripeFixedFeeCents: 25,
};

test('grosses up the minimum customer charge to cover wholesale, Stripe and PGNT fees', () => {
  const result = calculateFinalPrice(product, pricing);
  assert.equal(result.retailPriceCents, 268);
  assert.equal(result.wholesaleCostCents, 189);
  assert.equal(result.estimatedStripeFeeCents, 30);
  assert.equal(result.netAfterWholesaleAndStripeCents, 238);
  assert.equal(result.remainingProjectMarginCents, 0);
  assert.equal(result.finalPriceCents, 268);
  assert.equal(result.basePriceCents, 189);
});

test('one-cent lower or higher DT One retail reference does not distort the cost-based customer price', () => {
  const lower = calculateFinalPrice({ priceCents: 267, wholesalePriceCents: 189 }, pricing);
  const higher = calculateFinalPrice({ priceCents: 300, wholesalePriceCents: 189 }, pricing);
  assert.equal(lower.finalPriceCents, 268);
  assert.equal(higher.finalPriceCents, 268);
});

test('blocks a provider record when DT One retail reference is below wholesale', () => {
  assert.throws(
    () => calculateFinalPrice({ priceCents: 188, wholesalePriceCents: 189 }, pricing),
    /below the verified Wholesale cost/,
  );
});

test('keeps the fixed PGNT fee when Stripe percentage fee is zero', () => {
  const result = calculateFinalPrice(
    { priceCents: 238, wholesalePriceCents: 189 },
    { feeCents: 49, bonusPercent: 0, stripeFeePercent: 0, stripeFixedFeeCents: 0 },
  );
  assert.equal(result.finalPriceCents, 238);
  assert.equal(result.estimatedStripeFeeCents, 0);
});

test('respects Stripe minimum EUR card charge while preserving the provider price as reference', () => {
  const result = calculateFinalPrice(
    { priceCents: 49, wholesalePriceCents: 1 },
    { feeCents: 0, bonusPercent: 0, stripeFeePercent: 0, stripeFixedFeeCents: 0 },
  );
  assert.equal(result.finalPriceCents, 50);
});

test('rejects missing retail or wholesale prices and invalid Stripe settings', () => {
  assert.throws(() => calculateFinalPrice({ wholesalePriceCents: 189 }, pricing), /retail reference price/);
  assert.throws(() => calculateFinalPrice({ priceCents: 268 }, pricing), /wholesale price/);
  assert.throws(
    () => calculateFinalPrice(product, { ...pricing, stripeFeePercent: 100 }),
    /Invalid Stripe fee percentage/,
  );
});
