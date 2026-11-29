'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DESTINATION_CURRENCIES,
  isValidDestinationAmount,
} = require('../destination-amount-policy');
const fs = require('node:fs');
const path = require('node:path');

const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const flutterApp = fs.readFileSync(path.join(__dirname, '..', 'main.dart'), 'utf8');

test('destination currency mapping covers all four supported countries', () => {
  assert.deepEqual(DESTINATION_CURRENCIES, {
    AF: 'AFN', PK: 'PKR', IN: 'INR', BD: 'BDT',
  });
});

test('positive integer destination amounts are not restricted by a global 75–3000 cap', () => {
  for (const [country, currency] of Object.entries(DESTINATION_CURRENCIES)) {
    for (const amount of [1, 10, 74, 75, 3000, 3001, 5000, 100000]) {
      assert.equal(isValidDestinationAmount(country, currency, amount), true, country + ':' + amount);
    }
  }
});

test('rejects zero, negative, fractional, unsafe, unknown-country and mismatched-currency amounts', () => {
  for (const [country, currency] of Object.entries(DESTINATION_CURRENCIES)) {
    for (const amount of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, NaN]) {
      assert.equal(isValidDestinationAmount(country, currency, amount), false, country + ':' + amount);
    }
    assert.equal(isValidDestinationAmount(country, 'EUR', 100), false, country);
    const wrongCurrency = Object.values(DESTINATION_CURRENCIES).find(value => value !== currency);
    assert.equal(isValidDestinationAmount(country, wrongCurrency, 100), false, country);
  }
  assert.equal(isValidDestinationAmount('XX', 'XXX', 100), false);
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

test('price quote validates local currency and exact catalog product denomination', () => {
  const start = server.indexOf("app.get('/api/pricing/quote'");
  const end = server.indexOf("app.post('/api/payments/checkout'", start);
  assert.ok(start >= 0 && end > start);
  const route = server.slice(start, end);
  assert.match(route, /isValidDestinationAmount\(country, countryCurrency\(country\), amount\)/);
  assert.match(route, /isValidDestinationAmount\(country, product\.currency, Number\(product\.localAmount\)\)/);
});

test('Stripe payment currency remains EUR and is not used as destination amount currency', () => {
  assert.match(server, /function normalizePaymentCurrency/);
  assert.match(server, /Customer payment currency must be EUR/);
  assert.doesNotMatch(server, /PGNT_MIN_AMOUNT|PGNT_MAX_AMOUNT/);
});


test('Flutter amount input matches the server positive safe-integer policy', () => {
  assert.match(flutterApp, /bool isValidPositiveDestinationAmount/);
  assert.match(flutterApp, /isValidPositiveDestinationAmount\(value\)/);
  assert.match(flutterApp, /isValidPositiveDestinationAmount\(enteredAmount\)/);
  assert.match(flutterApp, /maxLength: 16/);
  assert.doesNotMatch(flutterApp, /value < 10 \|\| value > 3000|enteredAmount < 10 \|\| enteredAmount > 3000|10 - 3000|۱۰ څخه تر ۳۰۰۰/);
});
