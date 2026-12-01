'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { permissionForAdminRequest, SUPPORT_PERMISSIONS } = require('../admin-rbac');

test('support escalation uses a dedicated POST permission', () => {
  assert.equal(
    permissionForAdminRequest({ method: 'POST', path: '/api/admin/support/tickets/42/escalate' }),
    'support.tickets.escalate'
  );
  assert.ok(SUPPORT_PERMISSIONS.includes('support.tickets.escalate'));
});

test('ordinary ticket reply cannot be used as an escalation', () => {
  assert.equal(
    permissionForAdminRequest({ method: 'PATCH', path: '/api/admin/support/tickets/42' }),
    'support.tickets.reply'
  );
  assert.equal(
    permissionForAdminRequest({ method: 'POST', path: '/api/admin/support/tickets/42' }),
    'owner.only'
  );
});

test('malformed escalation paths are denied by default', () => {
  for (const path of [
    '/api/admin/support/tickets/0/escalate',
    '/api/admin/support/tickets/42/escalate/extra',
    '/api/admin/support/tickets/not-a-number/escalate',
  ]) {
    assert.equal(permissionForAdminRequest({ method: 'POST', path }), 'owner.only');
  }
});

test('owner-only finance and catalog routes remain owner-only', () => {
  assert.equal(permissionForAdminRequest({ method: 'POST', path: '/api/admin/refunds' }), 'owner.only');
  assert.equal(permissionForAdminRequest({ method: 'PATCH', path: '/api/admin/products/42' }), 'owner.only');
});

test('DT One master reconciliation routes are Owner-only for every method', () => {
  for (const [method, path] of [
    ['POST', '/api/admin/dtone/master-reconciliation/runs'],
    ['GET', '/api/admin/dtone/master-reconciliation/runs/123e4567-e89b-42d3-a456-426614174000'],
    ['GET', '/api/admin/dtone/master-reconciliation/runs/123e4567-e89b-42d3-a456-426614174000/report'],
    ['POST', '/api/admin/dtone/master-reconciliation/runs/123e4567-e89b-42d3-a456-426614174000/pause'],
    ['POST', '/api/admin/dtone/master-reconciliation/runs/123e4567-e89b-42d3-a456-426614174000/resume'],
  ]) {
    assert.equal(permissionForAdminRequest({ method, path }), 'owner.only');
  }
});

test('escalation acknowledgement and resolution remain Owner-only', () => {
  for (const path of [
    '/api/admin/support/escalations/1/acknowledge',
    '/api/admin/support/escalations/1/resolve',
    '/api/admin/support/escalations/not-a-number/resolve',
    '/api/admin/support/escalations/1/acknowledge/extra',
  ]) {
    assert.equal(permissionForAdminRequest({ method: 'POST', path }), 'owner.only');
  }
});
