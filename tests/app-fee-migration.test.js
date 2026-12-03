'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const databaseSql = fs.readFileSync(path.join(root, 'database.sql'), 'utf8');
const migrateJs = fs.readFileSync(path.join(root, 'migrate.js'), 'utf8');
const feeMigration = fs.readFileSync(
  path.join(root, 'migrations', '043_standard_pgnt_app_fee_49_cents.sql'),
  'utf8'
);

test('fresh database pricing defaults use the EUR 0.49 PGNT app fee', () => {
  assert.match(databaseSql, /fee_eur_cents INTEGER NOT NULL DEFAULT 49/);
  assert.match(databaseSql, /\('AF', 49, 72\.9927, 0\.00, TRUE\)/);
  assert.match(databaseSql, /\('PK', 49, NULL, 0\.00, TRUE\)/);
  assert.match(databaseSql, /\('IN', 49, NULL, 0\.00, TRUE\)/);
  assert.match(databaseSql, /\('BD', 49, NULL, 0\.00, TRUE\)/);
  assert.match(databaseSql, /COALESCE\(fee_eur_cents, 49\)/);
});

test('new four-country pricing seeds use EUR 0.49 without overwriting existing rows', () => {
  for (const country of ['AF', 'PK', 'IN', 'BD']) {
    assert.match(migrateJs, new RegExp(`\\('${country}', 49,`));
  }
  assert.match(migrateJs, /ON CONFLICT \(country\) DO NOTHING/);
  assert.match(migrateJs, /VALUES \('AF', 49, 72\\.9927, 0\\.00, TRUE, NOW\(\)\)/);
  assert.match(migrateJs, /UPDATE pricing_settings[\s\S]*?SET bonus_percent = 0/);
});

test('legacy fee normalization is explicitly opt-in and limited to known legacy values', () => {
  assert.match(migrateJs, /PGNT_APPLY_STANDARD_APP_FEE_49 !== "true"/);
  assert.match(migrateJs, /043_standard_pgnt_app_fee_49_cents/);
  assert.match(feeMigration, /fee_eur_cents IN \(59, 79\)/);
  assert.match(feeMigration, /SET fee_eur_cents = 49/);
  assert.doesNotMatch(feeMigration, /UPDATE product_catalog|UPDATE orders|UPDATE pricing_settings[\s\S]*stripe_fee_percent/);
});
