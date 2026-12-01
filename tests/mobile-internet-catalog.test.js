'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const migrate = fs.readFileSync(path.join(__dirname, '..', 'migrate.js'), 'utf8');
const migration = fs.readFileSync(
  path.join(__dirname, '..', 'migrations', '039_dtone_provider_benefits.sql'),
  'utf8',
);
const validityMigration = fs.readFileSync(
  path.join(__dirname, '..', 'migrations', '040_dtone_provider_validity.sql'),
  'utf8',
);
const flutter = fs.readFileSync(path.join(__dirname, '..', 'main.dart'), 'utf8');

function section(source, startToken, endToken) {
  const start = source.indexOf(startToken);
  const end = source.indexOf(endToken, start);
  assert.ok(start >= 0 && end > start, 'expected source section is missing');
  return source.slice(start, end);
}

test('customer internet catalog exposes only active verified mapped products and DT One benefits', () => {
  const route = section(
    server,
    "app.get('/api/countries/:countryCode/operators/:operatorKey/products'",
    '// Public, read-only list of configured payment currencies.',
  );
  for (const token of [
    "['AIRTIME', 'INTERNET']",
    'cop.active = TRUE',
    'cop.verified_at IS NOT NULL',
    'o.verified_at IS NOT NULL',
    'p.active = TRUE',
    'p.customer_category = $3',
    'p.product_id AS dtone_product_id',
    'p.provider_benefits',
    'p.provider_validity',
    'validity: row.provider_validity || null',
  ]) assert.ok(route.includes(token), 'missing safe catalog rule: ' + token);
});

test('internet quote and checkout resolve the exact mapped catalog product ID', () => {
  const quote = section(server, "app.get('/api/pricing/quote'", '// =====================================================\n// PART 4/8');
  const checkout = section(server, "app.post('/api/payments/checkout'", "app.post('/api/admin/stripe-dtone/sandbox-checkout'");
  assert.match(quote, /catalogProductId/);
  assert.ok(quote.includes("allowInactive: true, operatorKey: operatorKey || null, catalogProductId"));
  assert.match(checkout, /catalogProductId: input\.productId/);
  assert.match(server, /AND \(\$3::bigint IS NULL OR p\.id = \$3::bigint\)/);
  assert.match(server, /AND p\.amount = \$4/);
});

test('provider benefits migration is additive and preserves existing product activation state', () => {
  assert.match(migration, /ADD COLUMN IF NOT EXISTS provider_benefits JSONB NOT NULL DEFAULT '\[\]'::jsonb/);
  assert.match(migration, /CHECK \(jsonb_typeof\(provider_benefits\) = 'array'\)/);
  assert.doesNotMatch(migration, /UPDATE\s+product_catalog/i);
  assert.doesNotMatch(migration, /DELETE\s+FROM\s+product_catalog/i);
  assert.match(migrate, /039_dtone_provider_benefits/);
  assert.match(validityMigration, /ADD COLUMN IF NOT EXISTS provider_validity JSONB/);
  assert.match(validityMigration, /product-level validity object/);
  assert.doesNotMatch(validityMigration, /UPDATE\s+product_catalog/i);
});

test('Flutter exposes Airtime and Internet service choices and loads only server catalog products', () => {
  assert.match(flutter, /selectedServiceCategory = 'AIRTIME'/);
  assert.match(flutter, /serviceButton\('INTERNET'/);
  assert.match(flutter, /category': 'INTERNET'/);
  assert.match(flutter, /catalogProductId/);
  assert.match(flutter, /_internetBenefitSummary/);
  assert.match(flutter, /product\['validity'\]/);
  assert.match(flutter, /'Unlimited'/);
});

test('payment action is rendered inside the gold price card as in the reference design', () => {
  const priceCard = section(flutter, 'Widget buildPriceCard()', 'Widget buildPaymentButton()');
  const home = section(flutter, 'Widget buildHome()', 'Widget _buildScreenshotHeader()');
  assert.match(priceCard, /child:\s*buildPaymentButton\(\)/);
  assert.doesNotMatch(home, /buildPaymentButton\(\)/);
});

test('Flutter home follows the requested PGNT reference layout without removing existing tabs', () => {
  for (const token of [
    '_buildScreenshotHeader()',
    'Icons.workspace_premium_rounded',
    "serviceButton('TOPUP'",
    "serviceButton('INTERNET'",
    "'Country'",
    'FlutterContacts.native.showPicker',
    "label: 'Ticket'",
    "label: 'Wallet'",
    "label: 'Call'",
    "label: 'Help'",
    'Widget buildCall()',
    'buildHistory()',
    'buildWallet()',
    'buildSupport()',
  ]) assert.ok(flutter.includes(token), 'missing reference design element: ' + token);
});
