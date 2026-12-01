'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const start = server.indexOf('function calculateFinalPrice(product, pricing) {');
const end = server.indexOf('\n\n// Get a quote using server-side product and pricing data.', start);
assert.notEqual(start, -1, 'calculateFinalPrice must exist');
assert.ok(end > start, 'calculateFinalPrice source must have a clear boundary');

const calculateFinalPrice = vm.runInNewContext('(' + server.slice(start, end) + ')', {
  requirePositiveInteger(value, label) {
    if (!Number.isSafeInteger(value) || value <= 0) throw new Error(label);
    return value;
  },
  requireNonNegativeInteger(value, label) {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error(label);
    return value;
  },
  formatEuro(cents) { return '€' + (cents / 100).toFixed(2); },
});

const product = { priceCents: 268, wholesalePriceCents: 189 };
const pricing = {
  feeCents: 49, bonusPercent: 0,
  stripeFeePercent: 1.5, stripeFixedFeeCents: 25,
};

test('calculates the minimum cost-plus charge covering wholesale, Stripe and PGNT fees', () => {
  const result = calculateFinalPrice(product, pricing);
  assert.equal(result.retailPriceCents, 268);
  assert.equal(result.wholesaleCostCents, 189);
  assert.equal(result.estimatedStripeFeeCents, 30);
  assert.equal(result.netAfterWholesaleAndStripeCents, 49);
  assert.equal(result.remainingProjectMarginCents, 0);
  assert.equal(result.finalPriceCents, 268);
  assert.equal(result.basePriceCents, 189);
});

test('raises the customer charge above DT One Retail when retail margin is insufficient', () => {
  const result = calculateFinalPrice({ priceCents: 267, wholesalePriceCents: 189 }, pricing);
  assert.equal(result.finalPriceCents, 268);
  assert.equal(result.priceAboveRetailCents, 1);
});

test('matches the €2.29 example when the configured Stripe fee is €0.30', () => {
  const result = calculateFinalPrice(
    { priceCents: 250, wholesalePriceCents: 150 },
    { feeCents: 49, bonusPercent: 0, stripeFeePercent: 0, stripeFixedFeeCents: 30 }
  );
  assert.equal(result.finalPriceCents, 229);
  assert.equal(result.estimatedStripeFeeCents, 30);
  assert.equal(result.remainingProjectMarginCents, 0);
});

test('blocks checkout when DT One retail reference is below wholesale', () => {
  assert.throws(
    () => calculateFinalPrice({ priceCents: 188, wholesalePriceCents: 189 }, pricing),
    /Retail reference price is below the verified Wholesale cost/
  );
});

test('does not charge the higher DT One Retail reference when the cost-plus price is lower', () => {
  const result = calculateFinalPrice(
    { priceCents: 300, wholesalePriceCents: 189 },
    pricing
  );
  assert.equal(result.finalPriceCents, 268);
  assert.equal(result.remainingProjectMarginCents, 0);
});

test('uses Wholesale plus the PGNT fee when Stripe fees are zero', () => {
  const result = calculateFinalPrice(
    { priceCents: 238, wholesalePriceCents: 189 },
    { feeCents: 49, bonusPercent: 0, stripeFeePercent: 0, stripeFixedFeeCents: 0 }
  );
  assert.equal(result.finalPriceCents, 238);
  assert.equal(result.estimatedStripeFeeCents, 0);
});

test('rejects missing retail or wholesale prices and respects Stripe minimum EUR charge', () => {
  assert.throws(() => calculateFinalPrice({ wholesalePriceCents: 189 }, pricing), /retail reference price/);
  assert.throws(() => calculateFinalPrice({ priceCents: 268 }, pricing), /wholesale price/);
  const minimumCharge = calculateFinalPrice(
    { priceCents: 49, wholesalePriceCents: 1 },
    { feeCents: 0, bonusPercent: 0, stripeFeePercent: 0, stripeFixedFeeCents: 0 }
  );
  assert.equal(minimumCharge.finalPriceCents, 50);
});
