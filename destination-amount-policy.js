'use strict';

// Validate only the recipient country/currency and a positive integer amount.
// The authoritative DT One product controls the denomination or ranged limits;
// this helper deliberately contains no global minimum or maximum.
const DESTINATION_CURRENCIES = Object.freeze({
  AF: 'AFN',
  PK: 'PKR',
  IN: 'INR',
  BD: 'BDT',
});

function isValidDestinationAmount(country, currency, amount) {
  const code = String(country || '').trim().toUpperCase();
  const expectedCurrency = DESTINATION_CURRENCIES[code];
  const actualCurrency = String(currency || '').trim().toUpperCase();

  return Boolean(expectedCurrency) &&
    actualCurrency === expectedCurrency &&
    Number.isSafeInteger(amount) &&
    amount > 0;
}

module.exports = {
  DESTINATION_CURRENCIES,
  isValidDestinationAmount,
};
