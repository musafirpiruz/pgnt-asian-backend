'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const migrate = fs.readFileSync(path.join(root, 'migrate.js'), 'utf8');
const admin = fs.readFileSync(path.join(root, 'admin-panel.html'), 'utf8');

test('country pricing uses the saved country-specific PGNT fee without forcing €0.49', () => {
  const start = server.indexOf('async function getPricingSettings(client, country) {');
  const end = server.indexOf('\n}\n\n// Read an enabled product', start);
  assert.ok(start >= 0 && end > start);
  const reader = server.slice(start, end);
  assert.match(reader, /settings\.fee_eur_cents/);
  assert.doesNotMatch(reader, /PROJECT_APP_FEE_EUR_CENTS|fixed PGNT project fee/);
});

test('operator fee settings remain configurable and are added separately to the country PGNT app fee', () => {
  assert.match(server, /async function resolveProductPricing\(client, country, operator, product, pricing\)/);
  assert.match(server, /operator_pricing_settings/);
  assert.match(server, /const appFeeCents = requireNonNegativeInteger\(pricing\.feeCents, 'country PGNT app fee'\)/);
  assert.match(server, /const operatorSurchargeCents = fixed \+ Math\.ceil\(wholesale \* percent \/ 100\)/);
  assert.match(server, /const totalFeeCents = appFeeCents \+ operatorSurchargeCents/);
  assert.match(server, /app.put\('\/api\/admin\/operator-pricing\/:country\/:operator'/);
});

test('admin country pricing no longer rejects values other than 49 cents', () => {
  const start = server.indexOf("app.put('/api/admin/pricing/:country'");
  const end = server.indexOf('\n});', start) + 4;
  assert.ok(start >= 0 && end > start);
  const route = server.slice(start, end);
  assert.doesNotMatch(route, /PROJECT_APP_FEE_EUR_CENTS|fixed at €0\.49/);
  assert.match(route, /feeCents/);
});


test('quote and checkout use the shared wholesale-based calculator and retain provider retail as a reference', () => {
  assert.match(server, /require\('\.\/pricing-calculator'\)/);
  assert.match(server, /calculateFinalPrice\(product, pricing\)/);
  assert.match(server, /DT One Retail remains a reference\/validation value, not the customer charge/);
  assert.match(server, /pricingBasis: 'DT_ONE_WHOLESALE_PLUS_PGNT_FEE_PLUS_STRIPE'/);
});

test('unapproved fixed-fee migration 038 is not registered or retained', () => {
  assert.doesNotMatch(migrate, /038_uniform_project_fee_049/);
  assert.equal(fs.existsSync(path.join(root, 'migrations', '038_uniform_project_fee_049.sql')), false);
});


test('provider import and refresh routes require exact EUR cent amounts and EUR price units', () => {
  assert.match(server, /function isExactEuroCentAmount\(value\)/);
  assert.ok((server.match(/isExactEuroCentAmount\(retailEur\)/g) || []).length >= 3);
  assert.ok((server.match(/retailPriceCurrency !== 'EUR'/g) || []).length >= 3);
  assert.ok((server.match(/wholesalePriceCurrency !== 'EUR'/g) || []).length >= 3);
});

test('admin explains wholesale-based customer pricing and separates DT One retail reference', () => {
  assert.match(admin, /Wholesale عمده قیمت/);
  assert.match(admin, /PGNT فیس/);
  assert.match(admin, /Operator اضافي فیس/);
  assert.match(admin, /DT One Retail نرخ یوازې د پرتله کولو مرجع ده/);
});
