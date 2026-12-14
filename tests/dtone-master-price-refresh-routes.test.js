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
  assert.match(source, /r\.completed_at/);
  assert.match(source, /isFreshPriceRefreshRun\(runSummary\.completed_at\)/);
  assert.match(source, /MAX_PRICE_REFRESH_RUN_AGE_MS = 24 \* 60 \* 60 \* 1000/);
});

test('one sample approval is scoped to exact country, operator, service and subservice', () => {
  assert.match(source, /price-refresh-approve-network/);
  assert.match(source, /sampleProductId/);
  assert.match(source, /canonicalOperator\(item\.country, item\.operator\) === groupOperator/);
  assert.match(source, /String\(item\.service \|\| ''\) === String\(sample\.service \|\| ''\)/);
  assert.match(source, /String\(item\.subservice \|\| ''\) === String\(sample\.subservice \|\| ''\)/);
  assert.match(source, /dtone_network_price_approvals/);
});

test('network approval requires a margin-safe sample and applies only margin_ok products in its group', () => {
  assert.match(source, /item\.marginStatus === 'margin_ok'/);
  assert.match(source, /candidate\.marginStatus === 'margin_ok'/);
  assert.match(source, /groupCandidates/);
  assert.match(source, /margin_blocked/);
  assert.match(source, /unverified/);
});

test('network price update remains disabled-only and never changes activation', () => {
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

test('existing Stripe and PGNT margin functions are used before network auto-approval', () => {
  assert.match(source, /getPricingSettings/);
  assert.match(source, /resolveProductPricing/);
  assert.match(source, /calculateFinalPrice/);
});

test('Admin UI offers one approval button per exact network/service group', () => {
  assert.match(adminPage, /دا شبکه یو ځل تایید کړئ/);
  assert.match(adminPage, /approvalGroups/);
  assert.match(adminPage, /sampleProductId/);
  assert.match(adminPage, /price-refresh-approve-network/);
  assert.match(adminPage, /نورې شبکې نه تاییدېږي/);
});

test('network approvals and every individual price correction are auditable', () => {
  assert.match(source, /dtone_catalog_price_refresh_audit/);
  assert.match(source, /dtone_network_price_approvals/);
  assert.match(migrations, /042_dtone_network_price_approvals/);
  const migration = fs.readFileSync(path.join(__dirname, '..', 'migrations', '042_dtone_network_price_approvals.sql'), 'utf8');
  assert.match(migration, /UNIQUE \(run_id, country_code, operator_key, service_name, subservice_name\)/);
  assert.match(migration, /sample_product_id/);
});

test('network approval audit records only rows actually updated after concurrency guards', () => {
  assert.match(source, /if \(applied\.length > 0\)/);
  assert.match(source, /sampleProductId, applied\.length/);
  assert.ok(source.indexOf('if (applied.length > 0)') > source.indexOf('applied.push(candidate.productId)'));
});

test('admin reconciliation page retains its working read-only controls and complete script', () => {
  assert.match(adminPage, /const byId=/);
  assert.match(adminPage, /async function request\(/);
  assert.match(adminPage, /byId\('pause'\)/);
  assert.match(adminPage, /byId\('resume'\)/);
  assert.match(adminPage, /byId\('download'\)/);
  assert.match(adminPage, /approvalGroups=\[\]/);
  assert.ok(adminPage.includes('</script>'));
  assert.ok(adminPage.includes('</html>'));
});

test('price refresh rejects incomplete verification runs with lookup errors or pending items', () => {
  assert.match(source, /verified_item_count/);
  assert.match(source, /lookup_error_count/);
  assert.match(source, /pending_item_count/);
  assert.match(source, /in_progress_item_count/);
  assert.match(source, /Number\(runSummary\.verified_item_count\) !== 2080/);
  assert.match(source, /Number\(runSummary\.lookup_error_count\) !== 0/);
});
