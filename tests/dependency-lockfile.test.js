'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const packageJson = require('../package.json');
const lock = require('../package-lock.json');

test('npm dependency lockfile is committed and matches package.json', () => {
  assert.equal(lock.lockfileVersion, 3);
  assert.equal(lock.name, packageJson.name);
  assert.equal(lock.version, packageJson.version);
  assert.deepEqual(lock.packages[''].dependencies, packageJson.dependencies);
  assert.deepEqual(lock.packages[''].engines, packageJson.engines);
  assert.ok(Object.keys(lock.packages).length > 1);
});
