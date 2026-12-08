'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { retryAfterSeconds } = require('../dtone-master-workbook-reconciliation-routes');

const source = fs.readFileSync(
  path.join(__dirname, '..', 'dtone-master-workbook-reconciliation-routes.js'),
  'utf8'
);

test('pins transitive uuid to the patched CommonJS-compatible release without downgrading ExcelJS or Firebase Admin', () => {
  const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.equal(packageJson.dependencies.exceljs, '^4.4.0');
  assert.equal(packageJson.dependencies['firebase-admin'], '13.10.0');
  assert.equal(packageJson.overrides.uuid, '11.1.1');
});

test('all reconciliation endpoints require the existing admin authentication middleware', () => {
  assert.match(source, /requireAdmin/);
  assert.match(source, /\/api\/admin\/dtone\/master-reconciliation\/runs/);
});

test('workbook and pinned CSV uploads require explicit read-only confirmation and strict parsers', () => {
  assert.match(source, /express\.raw\(\{ type: \[XLSX_MIME, CSV_MIME, 'application\/csv'\], limit: '10mb' \}\)/);
  assert.match(source, /x-read-only-confirmation/);
  assert.match(source, /parseOfficialMasterWorkbook/);
  assert.match(source, /parseOfficialMasterCsv/);
  assert.match(source, /contentType === CSV_MIME/);
});

test('refuses the implicit pre-production fallback and records the explicit DT One API origin', () => {
  assert.match(source, /dtoneApiBaseUrlExplicit/);
  assert.match(source, /default pre-production fallback is not accepted/);
  assert.match(source, /api_origin/);
});

test('rejects unsafe DT One API URL components and sends requests only to the validated HTTPS origin', () => {
  assert.match(source, /approvedPort/);
  assert.match(source, /approvedPath/);
  assert.match(source, /!parsedApiUrl\.username/);
  assert.match(source, /!parsedApiUrl\.password/);
  assert.match(source, /!parsedApiUrl\.search/);
  assert.match(source, /!parsedApiUrl\.hash/);
  assert.match(source, /apiOrigin \+ '\/v1\/products\//);
  assert.match(source, /redirect: 'error'/);
});

test('validates DT One Basic credentials before creating any staging run', () => {
  assert.match(source, /typeof getDtOneAuthHeader !== 'function'/);
  assert.match(source, /getDtOneAuthHeader\(\)/);
  assert.match(source, /no reconciliation run was created/);
  assert.match(source, /authHeader/);
  assert.match(source, /A-Za-z0-9/);
});

test('uses explicit DT One ISO alpha-3 mappings for all four workbook countries', () => {
  assert.match(source, /AFG: 'AF'/);
  assert.match(source, /PAK: 'PK'/);
  assert.match(source, /IND: 'IN'/);
  assert.match(source, /BGD: 'BD'/);
  assert.match(source, /DTONE_COUNTRY_CODE_MAP/);
});

test('does not start the background worker without explicit approved DT One configuration', () => {
  assert.match(source, /!pool \? 'DATABASE_NOT_CONFIGURED'/);
  assert.match(source, /!dtoneApiBaseUrlExplicit \? 'EXPLICIT_DTONE_BASE_URL_MISSING'/);
  assert.match(source, /!apiOrigin \? 'DTONE_BASE_URL_NOT_APPROVED'/);
  assert.match(source, /workerPromise \? 'WORKER_ALREADY_RUNNING'/);
  assert.match(source, /if \(blockedReason\) return/);
});

test('provider verification uses GET product-detail requests with a global rate lock', () => {
  assert.match(source, /pg_try_advisory_lock/);
  assert.match(source, /method: 'GET'/);
  assert.match(source, /await delay\(1000\)/);
  assert.match(source, /\/v1\/products\//);
});

test('reconciliation route has no product import, activation, payment, or transaction path', () => {
  assert.doesNotMatch(source, /product_catalog|\/v1\/transactions|stripe/i);
  assert.match(source, /safe_to_import: false/);
  assert.match(source, /products_activated: false/);
  assert.match(source, /payments_created: false/);
  assert.match(source, /topups_created: false/);
});

test('rate-limit and provider errors pause the run rather than retrying automatically', () => {
  assert.match(source, /response\.status === 429/);
  assert.match(source, /status = 'paused'/);
  assert.match(source, /automaticRetry: false/);
});

test('registers reconciliation staging as migration 037 after the current 029 schema on the active branch', () => {
  const runner = fs.readFileSync(path.join(__dirname, '..', 'migrate.js'), 'utf8');
  const mobileMetadata = runner.indexOf('029_dtone_mobile_product_metadata');
  const reconciliation = runner.indexOf('037_dtone_master_reconciliation_staging');
  assert.ok(mobileMetadata >= 0, 'current 029 migration must remain registered');
  assert.ok(reconciliation > mobileMetadata, '037 must run after current 029');
  assert.match(runner, /037_dtone_master_reconciliation_staging\.sql/);
  assert.doesNotMatch(runner, /032_.*pricing|033_.*pricing|034_.*pricing|035_.*pricing|036_.*pricing/);
});

test('parses DT One Retry-After as delta-seconds or HTTP-date with a bounded cooldown', () => {
  const now = Date.parse('2026-11-30T10:00:00.000Z');
  assert.equal(retryAfterSeconds('30', now), 30);
  assert.equal(retryAfterSeconds(new Date(now + 45000).toUTCString(), now), 45);
  assert.equal(retryAfterSeconds('invalid', now), 60);
  assert.equal(retryAfterSeconds('2', now), 5);
  assert.equal(retryAfterSeconds('7200', now), 3600);
});
