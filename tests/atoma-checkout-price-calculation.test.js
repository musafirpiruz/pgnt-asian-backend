'use strict';
// Offline regression tests for the ATOMA catalog quote; no external calls.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { calculateFinalPrice } = require('../pricing-calculator');
const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const pricing = { feeCents: 49, bonusPercent: 0, stripeFeePercent: 1.5, stripeFixedFeeCents: 25 };

test('ATOMA 115 AFN quote is blocked when €2.10 retail cannot cover wholesale, Stripe and €0.49 PGNT fee', () => {
  assert.throws(
    () => calculateFinalPrice({ priceCents: 210, wholesalePriceCents: 189 }, pricing),
    /cannot cover DT One Wholesale, Stripe fees, and the configured PGNT fee/,
  );
});

test('customer charge remains the provider retail price when the margin is sufficient', () => {
  const quote = calculateFinalPrice({ priceCents: 300, wholesalePriceCents: 189 }, pricing);
  assert.equal(quote.retailPriceCents, 300);
  assert.equal(quote.finalPriceCents, 300);
  assert.equal(quote.appFeeCents, 49);
});

test('read-only catalog diagnostic reports provider retail and customer price without mutating records', () => {
  const routeStart = server.indexOf("app.get('/api/admin/catalog/:productId/pricing', requireAdmin");
  const routeEnd = server.indexOf('\n// Admin pricing overview.', routeStart);
  assert.notEqual(routeStart, -1);
  assert.ok(routeEnd > routeStart);
  const route = server.slice(routeStart, routeEnd);
  assert.ok(route.includes('estimatedCustomerPriceCents: preview.finalPriceCents'));
  assert.ok(route.includes('catalogRetailPriceEur:'));
  assert.ok(route.includes('catalogRetailPriceMatchesCalculatedPrice:'));
  assert.ok(route.includes('appFeeEur: Number((preview.appFeeCents / 100).toFixed(2))'));
  assert.ok(route.includes('readOnly: true'));
  assert.ok(route.includes('No product, order, payment, or setting was changed'));
  assert.ok(!route.includes('UPDATE product_catalog') && !route.includes('UPDATE pricing_settings') && !route.includes('stripe.checkout.sessions.create') && !route.includes('stripe.refunds.create'));
});
