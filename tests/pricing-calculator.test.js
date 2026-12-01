'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateFinalPrice } = require('../pricing-calculator');

const product = {
  priceCents: 210,
  wholesalePriceCents: 189,
};
const pricing = {
  feeCents: 49,
  bonusPercent: 0,
  stripeFeePercent: 1.5,
  stripeFixedFeeCents: 25,
};

test('customer price covers wholesale, the fixed €0.49 PGNT fee, and Stripe fees', () => {
  const quote = calculateFinalPrice(product, pricing);
  assert.equal(quote.wholesaleCostCents, 189);
  assert.equal(quote.feeCents, 49);
  assert.equal(quote.estimatedStripeFeeCents, 30);
  assert.equal(quote.finalPriceCents, 268);
  assert.equal(quote.formattedFinalPrice, '€2.68');
  assert.equal(quote.remainingProjectMarginCents, 0);
});

test('calculated price is the minimum cent amount that covers all costs', () => {
  const quote = calculateFinalPrice(product, pricing);
  const netAtQuote = quote.finalPriceCents - quote.estimatedStripeFeeCents;
  const netAtOneCentLess =
    quote.finalPriceCents - 1 -
    (Math.ceil((quote.finalPriceCents - 1) * pricing.stripeFeePercent / 100) +
      pricing.stripeFixedFeeCents);
  assert.ok(netAtQuote >= product.wholesalePriceCents + pricing.feeCents);
  assert.ok(netAtOneCentLess < product.wholesalePriceCents + pricing.feeCents);
});

test('DT One retail remains visible as a reference and does not replace wholesale-based customer pricing', () => {
  const quote = calculateFinalPrice(product, pricing);
  assert.equal(quote.retailPriceCents, 210);
  assert.equal(quote.finalPriceCents, 268);
  assert.equal(quote.basePriceCents, 189);
});

test('Stripe fee rounding is conservative and zero-percent Stripe pricing is supported', () => {
  const quote = calculateFinalPrice(
    { priceCents: 300, wholesalePriceCents: 200 },
    { feeCents: 49, bonusPercent: 0, stripeFeePercent: 0, stripeFixedFeeCents: 25 },
  );
  assert.equal(quote.finalPriceCents, 274);
  assert.equal(quote.estimatedStripeFeeCents, 25);
});

test('keeps the fixed PGNT app fee at €0.49 and itemizes any operator surcharge', () => {
  const quote = calculateFinalPrice(product, {
    ...pricing,
    appFeeCents: 49,
    operatorFeeCents: 10,
    feeCents: 59,
  });
  assert.equal(quote.appFeeCents, 49);
  assert.equal(quote.operatorFeeCents, 10);
  assert.equal(quote.feeCents, 59);
  assert.equal(quote.formattedAppFee, '€0.49');
  assert.equal(quote.remainingProjectMarginCents, 0);
});

test('rejects invalid provider pricing and invalid Stripe configuration', () => {
  assert.throws(() => calculateFinalPrice(
    { priceCents: 180, wholesalePriceCents: 189 }, pricing,
  ), /below the verified Wholesale cost/);
  assert.throws(() => calculateFinalPrice(
    product, { ...pricing, stripeFeePercent: 100 },
  ), /Invalid Stripe fee percentage/);
});
