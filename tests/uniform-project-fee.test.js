'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const migrate = fs.readFileSync(path.join(root, 'migrate.js'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'migrations', '038_uniform_project_fee_049.sql'), 'utf8');
const admin = fs.readFileSync(path.join(root, 'admin-panel.html'), 'utf8');

test('backend enforces one fixed €0.49 project fee for every supported country', () => {
  assert.match(server, /const PROJECT_APP_FEE_EUR_CENTS = 49;/);
  assert.match(server, /storedFeeCents !== PROJECT_APP_FEE_EUR_CENTS/);
  assert.match(server, /feeCents !== PROJECT_APP_FEE_EUR_CENTS/);
  assert.match(server, /fixed PGNT project fee of €0\.49/);
});

test('legacy operator fee settings cannot replace or reduce the fixed project fee', () => {
  const start = server.indexOf('async function resolveProductPricing(');
  const end = server.indexOf('\n}\n\nfunction calculateFinalPrice', start);
  assert.ok(start >= 0 && end > start, 'operator pricing resolver must exist');
  const resolver = server.slice(start, end);
  assert.match(resolver, /feeCents: PROJECT_APP_FEE_EUR_CENTS/);
  assert.doesNotMatch(resolver, /operator_pricing_settings|fee_percent|fee_eur_cents/);
  assert.match(server, /operatorOverridesEnabled: false/);
  assert.match(server, /Operator-specific fee overrides are disabled/);
});

test('admin country fee update accepts only exactly 49 EUR cents', () => {
  const start = server.indexOf("app.put('/api/admin/pricing/:country'");
  const end = server.indexOf('\n});', start) + 4;
  assert.ok(start >= 0 && end > start, 'admin country pricing route must exist');
  const route = server.slice(start, end);
  assert.match(route, /feeCents !== PROJECT_APP_FEE_EUR_CENTS/);
  assert.match(route, /requiredFeeEurCents: PROJECT_APP_FEE_EUR_CENTS/);
});

test('read-only admin dashboard explains the uniform €0.49 policy', () => {
  assert.match(admin, /ثابت €0\.49/);
  assert.match(admin, /پخواني ځانګړي فیسونه نه تطبیقېږي/);
});

test('migration normalizes supported-country settings and adds a database constraint', () => {
  assert.match(migration, /UPDATE pricing_settings[\s\S]*SET fee_eur_cents = 49/);
  assert.match(migration, /country IN \('AF', 'PK', 'IN', 'BD'\)/);
  assert.match(migration, /CHECK \([\s\S]*fee_eur_cents = 49/);
  assert.match(migrate, /038_uniform_project_fee_049/);
});

test('fee migration changes only pricing_settings rows and its fee constraint', () => {
  const sql = migration.replace(/--.*$/gm, '');
  const targets = [...sql.matchAll(/\b(?:UPDATE|ALTER TABLE)\s+([a-z_]+)/gi)].map(match => match[1]);
  assert.deepEqual(targets, ['pricing_settings', 'pricing_settings', 'pricing_settings']);
  assert.doesNotMatch(sql, /\b(?:INSERT INTO|DELETE FROM|TRUNCATE)\b/i);
});
