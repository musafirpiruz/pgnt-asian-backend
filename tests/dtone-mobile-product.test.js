'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyDtOneMobileProduct } = require('../dtone-mobile-product');

function product(overrides = {}) {
  return {
    id: 7191,
    name: '100 AFN',
    description: '100 AFN mobile recharge',
    type: 'FIXED_VALUE_RECHARGE',
    service: {
      id: 1,
      name: 'Mobile',
      subservice: { id: 11, name: 'Airtime' },
    },
    tags: ['AIRTIME'],
    benefits: [{ type: 'CREDITS', unit: 'AFN' }],
    validity: { quantity: 30, unit: 'DAY' },
    ...overrides,
  };
}

test('classifies Mobile/Airtime fixed recharge as customer-facing airtime', () => {
  const result = classifyDtOneMobileProduct(product());
  assert.equal(result.eligible, true);
  assert.equal(result.customerCategory, 'AIRTIME');
  assert.equal(result.serviceId, 1);
  assert.equal(result.subserviceId, 11);
  assert.equal(result.productType, 'FIXED_VALUE_RECHARGE');
  assert.deepEqual(result.reasons, []);
  assert.deepEqual(result.providerBenefits, [{ type: 'CREDITS', unit: 'AFN' }]);
  assert.deepEqual(result.providerValidity, { quantity: 30, unit: 'DAY' });
});

test('classifies Mobile/Bundle products only when DATA benefit is present', () => {
  const result = classifyDtOneMobileProduct(product({
    name: '5 GB 30 Days',
    service: { id: 1, name: 'Mobile', subservice: { id: 12, name: 'Bundle' } },
    tags: ['DATA'],
    benefits: [{ type: 'DATA', unit: 'GB' }],
    validity: { quantity: 7, unit: 'DAY' },
  }));
  assert.equal(result.eligible, true);
  assert.equal(result.customerCategory, 'INTERNET');
  assert.deepEqual(result.providerBenefits, [{ type: 'DATA', unit: 'GB' }]);
  assert.deepEqual(result.providerValidity, { quantity: 7, unit: 'DAY' });

  // Product tags alone must never establish a data entitlement.
  const tagOnly = classifyDtOneMobileProduct(product({
    name: '5 GB 30 Days',
    service: { id: 1, name: 'Mobile', subservice: { id: 12, name: 'Bundle' } },
    tags: ['DATA'],
    benefits: [{ type: 'CREDITS', unit: 'AFN' }],
  }));
  assert.equal(tagOnly.eligible, false);
  assert.ok(tagOnly.reasons.includes('bundle_does_not_confirm_data_benefit'));
});

test('includes a Mobile/Bundle only when the provider confirms a DATA benefit', () => {
  const dataBundle = classifyDtOneMobileProduct(product({
    name: '2 GB + 100 Minutes',
    service: { id: 1, name: 'Mobile', subservice: { id: 12, name: 'Bundle' } },
    benefits: [{ type: 'DATA', unit: 'GB' }, { type: 'TALKTIME', unit: 'MIN' }],
  }));
  assert.equal(dataBundle.eligible, true);
  assert.equal(dataBundle.customerCategory, 'INTERNET');

  const voiceOnly = classifyDtOneMobileProduct(product({
    name: '1000 Minutes 30 Days',
    service: { id: 1, name: 'Mobile', subservice: { id: 12, name: 'Bundle' } },
    benefits: [{ type: 'TALKTIME', unit: 'MIN' }],
    tags: ['VOICE'],
  }));
  assert.equal(voiceOnly.eligible, false);
  assert.ok(voiceOnly.reasons.includes('bundle_does_not_confirm_data_benefit'));
});

test('does not mistake DT One Mobile/Data SMS subservice for Internet bundles', () => {
  const result = classifyDtOneMobileProduct(product({
    name: 'SMS Pack',
    service: { id: 1, name: 'Mobile', subservice: { id: 13, name: 'Data' } },
    tags: ['DATA'],
    benefits: [{ type: 'DATA', unit: 'MB' }],
  }));
  assert.equal(result.eligible, false);
  assert.ok(result.reasons.includes('unsupported_mobile_subservice'));
});

test('excludes Utilities internet, television, eSIM, PIN and payment products', () => {
  const cases = [
    product({ service: { id: 3, name: 'Utilities', subservice: { id: 34, name: 'Internet' } } }),
    product({ service: { id: 3, name: 'Utilities', subservice: { id: 36, name: 'Television' } } }),
    product({ service: { id: 13, name: 'eSIM' } }),
    product({ type: 'FIXED_VALUE_PIN_PURCHASE' }),
    product({ type: 'RANGED_VALUE_PAYMENT' }),
  ];
  for (const item of cases) {
    assert.equal(classifyDtOneMobileProduct(item).eligible, false);
  }
});

test('ranged recharge is identified but not imported into the fixed-denomination catalog', () => {
  const result = classifyDtOneMobileProduct(product({
    type: 'RANGED_VALUE_RECHARGE',
    name: 'Open_Range',
  }));
  assert.equal(result.eligible, false);
  assert.equal(result.customerCategory, 'AIRTIME');
  assert.ok(result.reasons.includes('ranged_product_requires_range_catalog'));
});

test('rejects missing product names, unsupported subservices and invalid provider IDs', () => {
  assert.ok(classifyDtOneMobileProduct(product({ name: ' ' })).reasons.includes('missing_product_name'));
  assert.ok(classifyDtOneMobileProduct(product({
    service: { id: 1, name: 'Mobile', subservice: { id: 99, name: 'Other' } },
  })).reasons.includes('unsupported_mobile_subservice'));
  assert.ok(classifyDtOneMobileProduct(product({ id: 'not-an-id' })).reasons.includes('invalid_provider_product_id'));
});
