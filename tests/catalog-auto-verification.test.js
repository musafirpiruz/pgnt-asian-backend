'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateDtOneCatalogMatch, normalizeCatalogOperatorName } = require('../catalog-auto-verification');

function catalog(overrides = {}) {
  return {
    id: 12, product_id: '7194', country: 'AF', operator: 'ATOMA',
    amount: 115, currency: 'AFN', active: false,
    product_name: '115 AFN', service_id: 1, subservice_id: 11,
    product_type: 'FIXED_VALUE_RECHARGE', customer_category: 'AIRTIME', ...overrides,
  };
}
function provider(overrides = {}) {
  return {
    id: 7194,
    name: '115 AFN',
    type: 'FIXED_VALUE_RECHARGE',
    service: { id: 1, name: 'Mobile', subservice: { id: 11, name: 'Airtime' } },
    tags: ['AIRTIME'],
    benefits: [{ type: 'CREDITS', unit: 'AFN' }],
    validity: { quantity: 30, unit: 'DAY' },
    operator: { id: 88, name: 'ATOMA Afghanistan', country: { iso_code: 'AFG' } },
    destination: { amount: 115, unit: 'AFN' },
    prices: { retail: { amount: 2.10, unit: 'EUR' }, wholesale: { amount: 1.89, unit: 'EUR' } },
    ...overrides,
  };
}

test('accepts exact authoritative product match and returns EUR cents without activation', () => {
  const result = evaluateDtOneCatalogMatch(catalog(), provider());
  assert.equal(result.verified, true);
  assert.deepEqual(result.reasons, []);
  assert.equal(result.provider.wholesalePriceEurCents, 189);
  assert.equal(result.provider.retailPriceEurCents, 210);
  assert.deepEqual(result.provider.providerBenefits, [{ type: 'CREDITS', unit: 'AFN' }]);
  assert.deepEqual(result.provider.providerValidity, { quantity: 30, unit: 'DAY' });
  assert.equal(result.activationChanged, false);
  assert.equal(result.databaseModified, false);
  assert.equal(result.transactionCreated, false);
});

test('rejects product ID mismatch even when display identity matches', () => {
  const result = evaluateDtOneCatalogMatch(catalog(), provider({ id: 9999 }));
  assert.equal(result.verified, false);
  assert.ok(result.reasons.includes('provider_product_id_mismatch'));
});

test('rejects wrong country, operator, currency and denomination', () => {
  const cases = [
    [catalog({ country: 'PK', currency: 'PKR' }), provider()],
    [catalog({ operator: 'Roshan' }), provider()],
    [catalog({ currency: 'PKR' }), provider()],
    [catalog({ amount: 100 }), provider()],
  ];
  for (const [local, remote] of cases) {
    assert.equal(evaluateDtOneCatalogMatch(local, remote).verified, false);
  }
});

test('rejects unsupported product type and missing or invalid wholesale pricing', () => {
  assert.ok(evaluateDtOneCatalogMatch(catalog(), provider({ type: 'UNKNOWN' }))
    .reasons.includes('unsupported_product_type'));
  assert.ok(evaluateDtOneCatalogMatch(catalog(), provider({
    prices: { retail: { amount: 2.1, unit: 'EUR' }, wholesale: { amount: null, unit: 'EUR' } },
  })).reasons.includes('invalid_or_missing_eur_prices'));
  assert.ok(evaluateDtOneCatalogMatch(catalog(), provider({
    prices: { retail: { amount: 1.5, unit: 'EUR' }, wholesale: { amount: 1.9, unit: 'EUR' } },
  })).reasons.includes('invalid_or_missing_eur_prices'));
});

test('rejects provider prices unless both explicit units are EUR', () => {
  const result = evaluateDtOneCatalogMatch(catalog(), provider({
    prices: { retail: { amount: 2.1, unit: 'USD' }, wholesale: { amount: 1.89, unit: 'EUR' } },
  }));
  assert.equal(result.verified, false);
  assert.ok(result.reasons.includes('invalid_or_missing_eur_prices'));
});

test('requires an authoritative provider operator ID, not just a display name', () => {
  const missingId = provider({ operator: { name: 'ATOMA Afghanistan', country: { iso_code: 'AFG' } } });
  const result = evaluateDtOneCatalogMatch(catalog(), missingId);
  assert.equal(result.verified, false);
  assert.ok(result.reasons.includes('missing_or_invalid_provider_operator_id'));
});

test('never auto-verifies an already active catalog row', () => {
  const result = evaluateDtOneCatalogMatch(catalog({ active: true }), provider());
  assert.equal(result.verified, false);
  assert.ok(result.reasons.includes('active_catalog_row_not_eligible_for_auto_verification'));
});

test('fails closed for incomplete provider payloads', () => {
  assert.equal(evaluateDtOneCatalogMatch(catalog(), null).verified, false);
  assert.equal(evaluateDtOneCatalogMatch(catalog(), {}).verified, false);
});

test('auto-verifies only supported fixed recharge products with exact positive integer denominations', () => {
  for (const remote of [
    provider({ type: 'RANGED_VALUE_RECHARGE' }),
    provider({ type: 'FIXED_VALUE_PIN_PURCHASE' }),
    provider({ destination: { amount: 0, unit: 'AFN' } }),
    provider({ destination: { amount: -1, unit: 'AFN' } }),
    provider({ destination: { amount: 115.5, unit: 'AFN' } }),
  ]) {
    const result = evaluateDtOneCatalogMatch(catalog(), remote);
    assert.equal(result.verified, false);
    assert.ok(result.reasons.includes(remote.type === 'FIXED_VALUE_RECHARGE' ? 'denomination_mismatch' : 'unsupported_product_type'));
  }
});

test('fixed recharge verification accepts exact provider denominations below 75 and above 3000', () => {
  const cases = [
    ['AF', 'AFG', 'AFN', 'ATOMA'],
    ['PK', 'PAK', 'PKR', 'Jazz'],
    ['IN', 'IND', 'INR', 'Airtel'],
    ['BD', 'BGD', 'BDT', 'Grameenphone'],
  ];
  for (const [country, providerCountry, currency, operator] of cases) {
    for (const amount of [1, 74, 75, 3000, 3001, 5000]) {
      const local = catalog({ country, currency, operator, amount });
      const remote = provider({
        operator: { id: 88, name: operator, country: { iso_code: providerCountry } },
        destination: { amount, unit: currency },
      });
      assert.equal(evaluateDtOneCatalogMatch(local, remote).verified, true, country + ':' + amount);
      assert.equal(evaluateDtOneCatalogMatch(
        { ...local, amount: amount + 1 },
        remote,
      ).verified, false, country + ':' + amount + ':catalog denomination mismatch');
    }
  }
});


test('canonicalizes only the explicit Afghanistan ATOMA alias', () => {
  assert.equal(normalizeCatalogOperatorName('AF', ' ATOMA Afghanistan '), 'ATOMA');
  assert.equal(normalizeCatalogOperatorName('AF', 'ATOMA'), 'ATOMA');
  assert.equal(normalizeCatalogOperatorName('PK', 'ATOMA Pakistan'), 'ATOMA Pakistan');
  assert.equal(normalizeCatalogOperatorName('AF', 'Roshan Afghanistan'), 'Roshan Afghanistan');
});


test('rejects product-name mismatch even when provider ID and denomination match', () => {
  const result = evaluateDtOneCatalogMatch(catalog(), provider({ name: 'Different 115 AFN' }));
  assert.equal(result.verified, false);
  assert.ok(result.reasons.includes('product_name_mismatch'));
});

test('rejects a catalog row without stored provider product name or classification metadata', () => {
  const result = evaluateDtOneCatalogMatch(catalog({
    product_name: null,
    service_id: null,
    subservice_id: null,
    product_type: null,
    customer_category: null,
  }), provider());
  assert.equal(result.verified, false);
  assert.ok(result.reasons.includes('missing_catalog_product_name'));
  assert.ok(result.reasons.includes('catalog_product_classification_mismatch'));
});

test('rejects provider product from another service or subservice', () => {
  const utilities = evaluateDtOneCatalogMatch(catalog(), provider({
    service: { id: 3, name: 'Utilities', subservice: { id: 36, name: 'Television' } },
  }));
  assert.equal(utilities.verified, false);
  assert.ok(utilities.reasons.includes('not_mobile_service'));
});


test('rejects EUR prices that cannot be represented exactly in Stripe cents', () => {
  const result = evaluateDtOneCatalogMatch(catalog(), provider({
    prices: {
      retail: { amount: 2.101, unit: 'EUR' },
      wholesale: { amount: 1.891, unit: 'EUR' },
    },
  }));
  assert.equal(result.verified, false);
  assert.ok(result.reasons.includes('invalid_or_missing_eur_prices'));
});
