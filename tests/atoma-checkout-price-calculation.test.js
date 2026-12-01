'use strict';

// Focused regression tests for the documented ATOMA 115 AFN quote.
// Offline only: no server boot, database, Stripe, or DT One calls.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { calculateFinalPrice } = require('../pricing-calculator');

const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const pricing = {
  feeCents: 49,
  bonusPercent: 0,
  stripeFeePercent: 1.5,
  stripeFixedFeeCents: 25,
};

test('ATOMA 115 AFN customer price covers verified wholesale, €0.49 PGNT fee and Stripe', () => {
  const quote = calculateFinalPrice(
    { priceCents: 210, wholesalePriceCents: 189 },
    pricing,
  );
  assert.equal(quote.wholesaleCostCents, 189);
  assert.equal(quote.appFeeCents, 49);
  assert.equal(quote.estimatedStripeFeeCents, 30);
  assert.equal(quote.finalPriceCents, 268);
  assert.equal(quote.formattedFinalPrice, '€2.68');
  assert.equal(quote.remainingProjectMarginCents, 0);
});

test('customer price remains the minimum cent amount even when DT One retail reference is higher', () => {
  const quote = calculateFinalPrice(
    { priceCents: 300, wholesalePriceCents: 189 },
    pricing,
  );
  assert.equal(quote.retailPriceCents, 300);
  assert.equal(quote.finalPriceCents, 268);
});

test('read-only catalog diagnostic reports provider retail separately from the calculated customer price', () => {
  const routeStart = server.indexOf("app.get('/api/admin/catalog/:productId/pricing', requireAdmin");
  const routeEnd = server.indexOf('\n// Admin pricing overview.', routeStart);
  assert.notEqual(routeStart, -1);
  assert.ok(routeEnd > routeStart);
  const route = server.slice(routeStart, routeEnd);
  assert.ok(route.includes('estimatedCustomerPriceCents: preview.finalPriceCents'));
  assert.ok(route.includes('catalogRetailPriceEur:'));
  assert.ok(route.includes('calculatedPriceMinusCatalogRetailEur:'));
  assert.ok(route.includes('catalogRetailPriceMatchesCalculatedPrice:'));
  assert.ok(route.includes('appFeeEur: Number((preview.appFeeCents / 100).toFixed(2))'));
  assert.ok(route.includes('pricingBasis:'));
  assert.ok(route.includes('eligibleForCheckout: true'));
  assert.ok(route.includes('readOnly: true'));
  assert.ok(route.includes('No product, order, payment, or setting was changed'));
  assert.ok(!route.includes('UPDATE product_catalog') && !route.includes('UPDATE pricing_settings') && !route.includes('stripe.checkout.sessions.create') && !route.includes('stripe.refunds.create'));
});
