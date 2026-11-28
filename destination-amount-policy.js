'use strict';

// These limits apply to the recipient's destination currency, never to EUR.
// The Stripe payment amount is calculated separately from verified EUR prices.
const DESTINATION_CURRENCIES = Object.freeze({
  AF: 'AFN',
  PK: 'PKR',
  IN: 'INR',
  BD: 'BDT',
});
const MIN_DESTINATION_AMOUNT = 75;
const MAX_DESTINATION_AMOUNT = 3000;

function isValidDestinationAmount(country, currency, amount) {
  const code = String(country || '').trim().toUpperCase();
  const expectedCurrency = DESTINATION_CURRENCIES[code];
  const actualCurrency = String(currency || '').trim().toUpperCase();

  return Boolean(expectedCurrency) &&
    actualCurrency === expectedCurrency &&
    Number.isSafeInteger(amount) &&
    amount >= MIN_DESTINATION_AMOUNT &&
    amount <= MAX_DESTINATION_AMOUNT;
}

module.exports = {
  DESTINATION_CURRENCIES,
  MIN_DESTINATION_AMOUNT,
  MAX_DESTINATION_AMOUNT,
  isValidDestinationAmount,
};
