'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'dtone-master-price-refresh.js'), 'utf8');
const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const migrations = fs.readFileSync(path.join(__dirname, '..', 'migrate.js'), 'utf8');
const adminPage = fs.readFileSync(path.join(__dirname, '..', 'admin-dtone-master-reconciliation.html'), 'utf8');

test('bulk price refresh requires completed pinned 2,080-product report', () => {
  assert.match(source, /status !== 'completed'/);
  assert.match(source, /total_products\) !== 2080/);
  assert.match(source, /LATEST_EXPORT_SHA256/);
});

test('price refresh apply requires explicit per-product admin selection and rejects empty or duplicate lists', () => {
  assert.match(source, /const requestedIds = req\.body\?\.productIds/);
  assert.match(source, /requestedIds\.length < 1/);
  assert.match(source, /new Set\(requestedIds\.map\(String\)\)\.size !== requestedIds\.length/);
  assert.match(source, /approvalRequiredPerProduct: true/);
});

test('bulk apply updates only IDs explicitly selected by the admin', () => {
  assert.match(source, /const selectedIds = new Set\(requestedIds\.map\(String\)\)/);
  assert.match(source, /if \(!selectedIds\.has\(String\(candidate\.productId\)\)\) continue/);
  assert.match(source, /approvalMode: selectedIds\.size === 1 \? 'single_product' : 'explicitly_selected_products'/);
  assert.match(source, /approvalRequiredPerProduct: true/);
});

test('preview is read-only and apply requires explicit confirmation', () => {
  assert.match(source, /price-refresh-preview/);
  assert.match(source, /price-refresh-apply/);
  assert.match(source, /confirmPriceRefresh !== true/);
  assert.match(source, /safeToApply/);
});

test('only disabled fixed-value Mobile rows with exact product identity can be updated', () => {
  assert.match(source, /FIXED_VALUE_RECHARGE/);
  assert.match(source, /expected\.service !== 'Mobile'/);
  assert.match(source, /catalog\.active === true/);
  assert.match(source, /active = FALSE/);
  assert.match(source, /provider_identity_mismatch/);
  assert.match(source, /catalog_identity_mismatch/);
});

test('bulk price update changes only Retail and Wholesale EUR cents, never activation', () => {
  const update = source.slice(source.indexOf('UPDATE product_catalog'), source.indexOf('RETURNING id', source.indexOf('UPDATE product_catalog')));
  assert.match(update, /price_eur_cents = \$1/);
  assert.match(update, /wholesale_price_eur_cents = \$2/);
  const setClause = update.slice(update.indexOf('SET'), update.indexOf('WHERE'));
  assert.doesNotMatch(setClause, /active\s*=/);
  assert.match(source, /active = FALSE/);
  assert.match(source, /productActivationChanged: false/);
  assert.match(source, /paymentsCreated: false/);
  assert.match(source, /topupsCreated: false/);
});

test('margin is checked with the existing checkout pricing functions and blocked items remain disabled', () => {
  assert.match(source, /getPricingSettings/);
  assert.match(source, /resolveProductPricing/);
  assert.match(source, /calculateFinalPrice/);
  assert.match(source, /margin_blocked/);
  assert.match(source, /checkout remains fail-closed/);
});

test('Admin UI offers one-product approval and explicit selected-only approval', () => {
  assert.match(adminPage, /یوازې دا محصول تایید کړئ/);
  assert.match(adminPage, /ټاکل شوي محصولات تایید او اصلاح کړئ/);
  assert.match(adminPage, /price-candidate-check/);
  assert.match(adminPage, /نور محصولات به نه تاییدېږي/);
  assert.match(adminPage, /productIds:ids/);
});

test('all price changes are auditable and the audit migration is registered', () => {
  assert.match(source, /dtone_catalog_price_refresh_audit/);
  assert.match(migrations, /041_dtone_catalog_price_refresh_audit/);
  const migration = fs.readFileSync(path.join(__dirname, '..', 'migrations', '041_dtone_catalog_price_refresh_audit.sql'), 'utf8');
  assert.match(migration, /UNIQUE \(run_id, product_id\)/);
  assert.match(migration, /margin_status/);
});
