'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseRangedProductCapability,
  isValidRangedDestinationAmount,
} = require('../dtone-ranged');

function product(overrides = {}) {
  return {
    id: 98765,
    type: 'RANGED_VALUE_RECHARGE',
    destination: {
      unit: 'AFN',
      amount: { min: 10, max: 5000, increment: 10 },
    },
    accepted_calculation_modes: ['DESTINATION_AMOUNT'],
    ...overrides,
  };
}

test('parses provider ranged capability and preserves the exact DT One bounds', () => {
  const capability = parseRangedProductCapability(product());
  assert.ok(capability);
  assert.equal(capability.productId, '98765');
  assert.equal(capability.destinationCurrency, 'AFN');
  assert.equal(capability.minAmount, 10);
  assert.equal(capability.maxAmount, 5000);
  assert.equal(capability.selectableMinAmount, 10);
  assert.equal(capability.selectableMaxAmount, 5000);
  assert.equal(capability.active, false);
});

test('does not intersect valid provider ranges with a global PGNT cap', () => {
  const capability = parseRangedProductCapability(product({
    destination: { unit: 'PKR', amount: { min: 25, max: 25000, increment: 25 } },
  }));
  assert.equal(capability.selectableMinAmount, 25);
  assert.equal(capability.selectableMaxAmount, 25000);

  const highMinimum = parseRangedProductCapability(product({
    destination: { unit: 'INR', amount: { min: 5000, max: 15000, increment: 5 } },
  }));
  assert.equal(highMinimum.selectableMinAmount, 5000);
  assert.equal(highMinimum.selectableMaxAmount, 15000);
});

test('rejects invalid, unsupported, or incomplete provider ranged metadata', () => {
  assert.equal(parseRangedProductCapability(null), null);
  assert.equal(parseRangedProductCapability({ type: 'FIXED_VALUE_RECHARGE' }), null);
  assert.equal(parseRangedProductCapability(product({
    accepted_calculation_modes: ['SOURCE_AMOUNT'],
  })), null);
  assert.equal(parseRangedProductCapability(product({
    destination: { unit: 'AFN', amount: { min: 10, max: 3000 } },
  })), null);
  assert.equal(parseRangedProductCapability(product({
    destination: { unit: 'AFN', amount: { min: 3000, max: 10, increment: 1 } },
  })), null);
  assert.equal(parseRangedProductCapability(product({
    destination: { unit: 'UNKNOWN', amount: { min: 10, max: 3000, increment: 1 } },
  })), null);
});

test('accepts only integer amounts within provider bounds and exact increments', () => {
  const capability = parseRangedProductCapability(product({
    destination: { unit: 'AFN', amount: { min: 50, max: 5000, increment: 50 } },
  }));
  for (const amount of [50, 100, 500, 3000, 5000]) {
    assert.equal(isValidRangedDestinationAmount(amount, capability), true);
  }
  for (const amount of [10, 49, 75, 5001, 50.5, 'abc']) {
    assert.equal(isValidRangedDestinationAmount(amount, capability), false);
  }
});

test('accepts provider ranges below 75 and above 3000 when provider allows them', () => {
  const capability = parseRangedProductCapability(product({
    destination: { unit: 'BDT', amount: { min: 10, max: 10000, increment: 1 } },
  }));
  for (const amount of [10, 74, 75, 3000, 3001, 10000]) {
    assert.equal(isValidRangedDestinationAmount(amount, capability), true);
  }
});

test('rejects fractional local-currency bounds and increments until decimal support exists', () => {
  assert.equal(parseRangedProductCapability(product({
    destination: { unit: 'AFN', amount: { min: 10.5, max: 3000, increment: 0.5 } },
  })), null);
});

test('requires a verified provider capability before accepting ranged amounts', () => {
  assert.equal(isValidRangedDestinationAmount(100, null), false);
});
