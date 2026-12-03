'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  exactEuroCents,
  isPriceOnlyMismatch,
  classifyPriceRefreshItem,
  classifyPricingFailure,
  isFreshPriceRefreshRun,
  MAX_PRICE_REFRESH_RUN_AGE_MS,
} = require('../dtone-master-price-refresh');

test('parses only exact positive EUR cent amounts', () => {
  assert.equal(exactEuroCents('4.25'), 425);
  assert.equal(exactEuroCents('4'), 400);
  assert.equal(exactEuroCents('4.255'), null);
  assert.equal(exactEuroCents('0'), null);
  assert.equal(exactEuroCents('-1.00'), null);
});

test('accepts only mismatches whose differences are exclusively Retail and Wholesale prices', () => {
  assert.equal(isPriceOnlyMismatch({status:'mismatch',differences:['retailPriceEur','wholesalePriceEur']}), true);
  assert.equal(isPriceOnlyMismatch({status:'mismatch',differences:['operator','retailPriceEur']}), false);
  assert.equal(isPriceOnlyMismatch({status:'matched',differences:[]}), false);
});

function item(overrides = {}) {
  return {
    status: 'mismatch',
    differences: ['retailPriceEur','wholesalePriceEur'],
    expected: {
      productId:'1643',country:'BD',operator:'Airtel Bangladesh',service:'Mobile',
      subservice:'Data',productType:'FIXED_VALUE_RECHARGE',
      destinationCurrency:'BDT',destinationAmount:'398',
    },
    provider: {
      productId:'1643',country:'BD',operator:'Airtel Bangladesh',service:'Mobile',
      subservice:'Data',productType:'FIXED_VALUE_RECHARGE',
      destinationCurrency:'BDT',destinationAmount:'398',
      wholesalePriceEur:'3.82',wholesalePriceCurrency:'EUR',
      retailPriceEur:'4.25',retailPriceCurrency:'EUR',
    },
    catalogRows: [{
      id:10,product_id:'1643',country:'BD',operator:'Airtel Bangladesh',
      amount:'398',currency:'BDT',product_type:'FIXED_VALUE_RECHARGE',
      service_name:'Mobile',subservice_name:'Data',
      price_eur_cents:432,wholesale_price_eur_cents:388,active:false,
    }],
    ...overrides,
  };
}

test('marks exact fixed Mobile catalog identity as eligible', () => {
  const result = classifyPriceRefreshItem(item(), item().catalogRows);
  assert.equal(result.status,'eligible');
  assert.equal(result.retailCents,425);
  assert.equal(result.wholesaleCents,382);
});

test('rejects provider identity differences, ranged products, and active products', () => {
  assert.equal(classifyPriceRefreshItem(item({provider:{...item().provider,operator:'Wrong operator'}}),item().catalogRows).status,'provider_identity_mismatch');
  assert.equal(classifyPriceRefreshItem(item({expected:{...item().expected,productType:'RANGED_VALUE_RECHARGE'}}),item().catalogRows).status,'unsupported_product_type');
  assert.equal(classifyPriceRefreshItem(item(),[{...item().catalogRows[0],active:true}]).status,'active_product_requires_separate_review');
});

test('rejects missing, duplicate, malformed and insufficient provider EUR prices', () => {
  assert.equal(classifyPriceRefreshItem(item(),[]).status,'catalog_product_not_found');
  assert.equal(classifyPriceRefreshItem(item(),[item().catalogRows[0],item().catalogRows[0]]).status,'catalog_product_ambiguous');
  assert.equal(classifyPriceRefreshItem(item({provider:{...item().provider,retailPriceEur:'4.255'}}),item().catalogRows).status,'provider_eur_prices_invalid');
  assert.equal(classifyPriceRefreshItem(item({provider:{...item().provider,retailPriceEur:'3.00'}}),item().catalogRows).status,'provider_eur_prices_invalid');
});

test('accepts only the explicit ATOMA Afghanistan operator alias', () => {
  const sample=item({
    expected:{...item().expected,country:'AF',operator:'ATOMA',destinationCurrency:'AFN'},
    provider:{...item().provider,country:'AF',operator:'ATOMA Afghanistan',destinationCurrency:'AFN'},
    catalogRows:[{...item().catalogRows[0],country:'AF',operator:'ATOMA',currency:'AFN'}],
  });
  assert.equal(classifyPriceRefreshItem(sample,sample.catalogRows).status,'eligible');
});

test('classifies only a confirmed Retail margin shortfall as margin_blocked', () => {
  assert.equal(classifyPricingFailure(new Error(
    'DT One Retail price cannot cover DT One Wholesale, Stripe fees, and the configured PGNT fee.'
  )).status, 'margin_blocked');
});

test('keeps missing settings, invalid settings and database errors unverified', () => {
  for (const message of [
    'Pricing settings are not configured.',
    'Pricing settings are disabled or invalid.',
    'Invalid Stripe fee percentage.',
    'database connection failed',
  ]) {
    const result = classifyPricingFailure(new Error(message));
    assert.equal(result.status, 'unverified');
    assert.equal(result.message, message);
  }
});


test('price refresh accepts only verification runs completed within the last 24 hours', () => {
  const now = Date.parse('2026-12-03T13:00:00.000Z');
  assert.equal(MAX_PRICE_REFRESH_RUN_AGE_MS, 24 * 60 * 60 * 1000);
  assert.equal(isFreshPriceRefreshRun('2026-12-03T12:00:00.000Z', now), true);
  assert.equal(isFreshPriceRefreshRun('2026-12-02T13:00:00.000Z', now), true);
  assert.equal(isFreshPriceRefreshRun('2026-12-02T12:59:59.999Z', now), false);
  assert.equal(isFreshPriceRefreshRun('2026-12-03T13:00:00.001Z', now), false);
  assert.equal(isFreshPriceRefreshRun('not-a-date', now), false);
  assert.equal(isFreshPriceRefreshRun(null, now), false);
});
