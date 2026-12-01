'use strict';

// Focused regression tests for the documented ATOMA 115 AFN quote.
// Offline only: no server boot, database, Stripe, or DT One calls.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const start = server.indexOf('function calculateFinalPrice(product, pricing) {');
const end = server.indexOf('\n\n// Get a quote using server-side product and pricing data.', start);
assert.notEqual(start, -1);
assert.ok(end > start);
const calculate = vm.runInNewContext('(' + server.slice(start, end) + ')', {
  requirePositiveInteger(value, label) {
    if (!Number.isSafeInteger(value) || value <= 0) throw new Error('Invalid ' + label + '.');
    return value;
  },
  requireNonNegativeInteger(value, label) {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid ' + label + '.');
    return value;
  },
  formatEuro(cents) { return '€' + (cents / 100).toFixed(2); },
});

const pricing = {
  feeCents: 49,
  bonusPercent: 0,
  stripeFeePercent: 1.5,
  stripeFixedFeeCents: 25,
};

test('ATOMA cost-plus quote covers wholesale, Stripe and the configured PGNT fee', () => {
  const quote = calculate({ priceCents: 268, wholesalePriceCents: 189 }, pricing);
  assert.equal(quote.finalPriceCents, 268, 'minimum safe customer charge is €2.68 for these configured costs');
  assert.equal(quote.estimatedStripeFeeCents, 30);
  assert.equal(quote.netAfterWholesaleAndStripeCents, 49);
  assert.equal(quote.remainingProjectMarginCents, 0);
});

test('ATOMA price is grossed up from Wholesale when DT One Retail is below the safe cost-plus price', () => {
  const quote = calculate({ priceCents: 210, wholesalePriceCents: 189 }, pricing);
  assert.equal(quote.finalPriceCents, 268);
  assert.equal(quote.priceAboveRetailCents, 58);
  assert.equal(quote.remainingProjectMarginCents, 0);
});

test('production calculator uses DT One retail as final price and never grosses it up', () => {
  const source = server.slice(start, end);
  assert.ok(source.includes('product.priceCents'));
  assert.ok(source.includes('finalPriceCents,'));
  assert.ok(source.includes('finalPriceCents - wholesaleCostCents - estimatedStripeFeeCents'));
  assert.ok(!source.includes('while ('));
  assert.ok(source.includes('DT One Retail remains a market-reference value'));
});

test('read-only diagnostic reports DT One retail equality and margin eligibility', () => {
  const routeStart = server.indexOf("app.get('/api/admin/catalog/:productId/pricing', requireAdmin");
  const routeEnd = server.indexOf('\n// Admin pricing overview.', routeStart);
  assert.notEqual(routeStart, -1);
  assert.ok(routeEnd > routeStart);
  const route = server.slice(routeStart, routeEnd);
  assert.ok(route.includes('estimatedCustomerPriceCents: preview.finalPriceCents'));
  assert.ok(route.includes('catalogRetailPriceEur:'));
  assert.ok(route.includes('calculatedPriceMinusCatalogRetailEur:'));
  assert.ok(route.includes('catalogRetailPriceMatchesCalculatedPrice:'));
  assert.ok(route.includes('remainingProjectMarginEur:'));
  assert.ok(route.includes('eligibleForCheckout: true'));
  assert.ok(route.includes('readOnly: true'));
  assert.ok(route.includes('No product, order, payment, or setting was changed'));
  assert.ok(!route.includes('UPDATE product_catalog') && !route.includes('UPDATE pricing_settings') && !route.includes('stripe.checkout.sessions.create') && !route.includes('stripe.refunds.create'));
});
