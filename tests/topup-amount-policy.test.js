'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DESTINATION_CURRENCIES,
  MIN_DESTINATION_AMOUNT,
  MAX_DESTINATION_AMOUNT,
  isValidDestinationAmount,
} = require('../destination-amount-policy');
const fs = require('node:fs');
const path = require('node:path');

const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');

test('minimum and maximum are recipient-currency units, not EUR amounts', () => {
  assert.equal(MIN_DESTINATION_AMOUNT, 75);
  assert.equal(MAX_DESTINATION_AMOUNT, 3000);
  assert.deepEqual(DESTINATION_CURRENCIES, {
    AF: 'AFN', PK: 'PKR', IN: 'INR', BD: 'BDT',
  });
});

test('75 local units are accepted independently for all four destination currencies', () => {
  for (const [country, currency] of Object.entries(DESTINATION_CURRENCIES)) {
    assert.equal(isValidDestinationAmount(country, currency, 75), true, country);
    assert.equal(isValidDestinationAmount(country, currency, 3000), true, country);
  }
});

test('amounts below 75, above 3000, and non-integer values are rejected', () => {
  for (const [country, currency] of Object.entries(DESTINATION_CURRENCIES)) {
    assert.equal(isValidDestinationAmount(country, currency, 74), false, country);
    assert.equal(isValidDestinationAmount(country, currency, 3001), false, country);
    assert.equal(isValidDestinationAmount(country, currency, 75.5), false, country);
  }
});

test('wrong destination currency and EUR are rejected for every country', () => {
  for (const [country, currency] of Object.entries(DESTINATION_CURRENCIES)) {
    assert.equal(isValidDestinationAmount(country, 'EUR', 75), false, country);
    const wrongCurrency = Object.values(DESTINATION_CURRENCIES).find(value => value !== currency);
    assert.equal(isValidDestinationAmount(country, wrongCurrency, 75), false, country);
  }
});

test('checkout validates operator-entered amounts against country destination currency', () => {
  const start = server.indexOf('function validateCheckoutInput(body)');
  const end = server.indexOf('// =====================================================', start);
  assert.ok(start >= 0 && end > start);
  const validator = server.slice(start, end);
  assert.match(validator, /isValidDestinationAmount\(country, recipientCurrency, amount\)/);
  assert.match(validator, /recipientCurrency,/);
  assert.match(server, /isValidDestinationAmount\(input\.country, product\.currency, Number\(product\.localAmount\)\)/);
});

test('price quote validates the local amount and returned product currency', () => {
  const start = server.indexOf("app.get('/api/pricing/quote'");
  const end = server.indexOf("app.post('/api/payments/checkout'", start);
  assert.ok(start >= 0 && end > start);
  const route = server.slice(start, end);
  assert.match(route, /isValidDestinationAmount\(country, countryCurrency\(country\), amount\)/);
  assert.match(route, /isValidDestinationAmount\(country, product\.currency, Number\(product\.localAmount\)\)/);
});

test('Stripe payment currency remains EUR and is not used as the top-up minimum currency', () => {
  assert.match(server, /function normalizePaymentCurrency/);
  assert.match(server, /Customer payment currency must be EUR/);
  assert.doesNotMatch(server, /PGNT_MIN_AMOUNT|PGNT_MAX_AMOUNT/);
});
