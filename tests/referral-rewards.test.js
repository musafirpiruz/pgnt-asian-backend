// Source-level regression checks for referral reward safety.
// These tests never call Stripe, DT One, or the database.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const checkoutStart = server.indexOf("app.post('/api/payments/checkout'");
const checkoutEnd = server.indexOf("// Dedicated Stripe + DT One end-to-end test.", checkoutStart);
const checkout = checkoutStart >= 0 && checkoutEnd > checkoutStart
  ? server.slice(checkoutStart, checkoutEnd)
  : '';
const callbackStart = server.indexOf("app.post('/api/dtone/callback'");
const callbackEnd = server.indexOf("// Register the tightly restricted DT One pre-production test routes.", callbackStart);
const callback = callbackStart >= 0 && callbackEnd > callbackStart
  ? server.slice(callbackStart, callbackEnd)
  : '';

test('checkout never accepts customer-supplied referral codes or install identifiers', () => {
  assert.notEqual(checkoutStart, -1);
  assert.match(checkout, /optionalCheckoutFirebaseAuth/);
  assert.match(checkout, /req\.auth\?\.uid/);
  assert.match(checkout, /referral_firebase_uid/);
  assert.match(checkout, /req\.body\?\.referralInstallId/);
  assert.match(checkout, /REFERRAL_IDENTITY_VERIFICATION_REQUIRED/);
  assert.doesNotMatch(checkout, /referralCode\s*=\s*req\.body|referralInstallId\s*=\s*req\.body/);
});

test('new checkout orders store only a server-verified Firebase UID and never a client install identity', () => {
  assert.match(checkout, /referralFirebaseUid = req\.auth\?\.uid/);
  assert.match(checkout, /referral_firebase_uid/);
  assert.match(checkout, /referral_install_id/);
  assert.match(checkout, /NULL, \$13, NOW\(\), NOW\(\)/);
  assert.match(checkout, /req\.body\?\.referralInstallId/);
  assert.doesNotMatch(checkout, /referralInstallId\s*=\s*req\.body/);
});

test('reward ledger is written only on final DT One completed status and is idempotent', () => {
  assert.notEqual(callbackStart, -1);
  assert.match(callback, /nextStatus === 'completed'/);
  assert.match(callback, /INSERT INTO referral_ledger/);
  assert.match(callback, /ON CONFLICT DO NOTHING/);
  assert.match(callback, /first_paid_at = COALESCE\(first_paid_at, NOW\(\)\)/);
});

test('deactivating a code after checkout does not block an already reserved reward', () => {
  const awardStart = callback.indexOf('const ensureReferralRewardRecorded = async');
  const awardEnd = callback.indexOf('// DT One may retry a callback', awardStart);
  const award = awardStart >= 0 && awardEnd > awardStart ? callback.slice(awardStart, awardEnd) : '';
  assert.match(award, /status = 'reserved'/);
  assert.match(award, /status = 'pending'/);
  assert.doesNotMatch(award, /rows\[0\]\.active === true/);
});

test('failed or review statuses cannot directly award referral credit', () => {
  assert.match(callback, /nextStatus === 'completed'/);
  assert.doesNotMatch(callback, /nextStatus === 'failed'[\s\S]{0,300}INSERT INTO referral_ledger/);
});

test('referral tests are source-only and never call provider APIs', () => {
  const source = fs.readFileSync(__filename, 'utf8');
  assert.ok(source.includes('fs.readFileSync'));
  assert.doesNotMatch(source, /fetch\s*\(/);
  assert.doesNotMatch(source, /refunds\.create/);
});

test('checkout does not reserve referral rewards before owner identity and reward eligibility are verified', () => {
  assert.doesNotMatch(checkout, /INSERT INTO referral_ledger/);
  assert.match(checkout, /REFERRAL_IDENTITY_VERIFICATION_REQUIRED/);
  assert.doesNotMatch(checkout, /INSERT INTO referral_ledger|SET status = 'reserved'/);
});

test('successful DT One callback promotes a reservation instead of consuming a second slot', () => {
  assert.match(callback, /SET status = 'pending', updated_at = NOW\(\)/);
  assert.match(callback, /status = 'reserved'/);
  assert.match(callback, /first_order_id = COALESCE\(first_order_id, \$1\)/);
});

test('migration allows reserved ledger entries and only one active reward per install', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'migrate.js'), 'utf8');
  assert.match(source, /009_referral_reward_reservations/);
  assert.match(source, /'reserved','pending','approved','paid','reversed'/);
  assert.match(source, /uq_referral_ledger_active_install/);
});

test('failed Stripe checkout payment releases only a reservation for the matching unpaid order', () => {
  const start = server.indexOf('async function markCheckoutPaymentFailed');
  const end = server.indexOf('// Record refund state only', start);
  const fn = server.slice(start, end);
  assert.match(fn, /status = 'payment_failed'/);
  assert.match(fn, /status = 'reversed'/);
  assert.match(fn, /WHERE order_id = \$1 AND status = 'reserved'/);
});

test('Stripe checkout creation failure releases the reserved referral slot', () => {
  assert.match(checkout, /let stripeSessionCreated = false/);
  assert.match(checkout, /stripeSessionCreated = true/);
  assert.match(checkout, /!stripeSessionCreated/);
  assert.match(checkout, /Checkout reservation cleanup failed/);
  assert.ok(checkout.includes("SET status = 'reversed'"));
  assert.ok(checkout.includes("WHERE order_id = $1 AND status = 'reserved'"));
});

test('checkout reads referral attribution only from the verified UID and active internal invite record', () => {
  assert.match(checkout, /FROM referral_attributions ra/);
  assert.match(checkout, /JOIN referral_codes rc ON rc\.code = ra\.referral_code/);
  assert.match(checkout, /WHERE ra\.firebase_uid = \$1/);
  assert.match(checkout, /rc\.active = TRUE/);
  assert.match(checkout, /req\.body\?\.referralCode/);
  assert.match(checkout, /req\.body\?\.referralInstallId/);
  assert.match(checkout, /REFERRAL_IDENTITY_VERIFICATION_REQUIRED/);
  assert.doesNotMatch(checkout, /referralCode\s*=\s*req\.body|referralInstallId\s*=\s*req\.body/);
});

test('repeated successful DT One callbacks cannot promote or insert a second reward', () => {
  assert.ok(callback.includes("WHERE order_id = $1 AND install_id_hash = $2"));
  assert.ok(callback.includes("status = 'reserved'"));
  assert.ok(callback.includes("RETURNING id"));
  assert.ok(callback.includes("if (!rewardRecorded)"));
  assert.ok(callback.includes("ON CONFLICT DO NOTHING"));
  assert.ok(callback.includes("first_paid_at = COALESCE(first_paid_at, NOW())"));
});


test('duplicate completed DT One callbacks reconcile a missing referral reward without downgrading the order', () => {
  const duplicateStart = callback.indexOf("if (order.status === 'completed')");
  const duplicateEnd = callback.indexOf('// Never allow a callback to change an order', duplicateStart);
  const duplicate = duplicateStart >= 0 && duplicateEnd > duplicateStart
    ? callback.slice(duplicateStart, duplicateEnd)
    : '';
  assert.match(duplicate, /providerStatus === 'completed'/);
  assert.match(duplicate, /ensureReferralRewardRecorded\(order\)/);
  assert.match(duplicate, /status: 'completed'/);
  assert.match(duplicate, /duplicate: true/);
  assert.match(callback, /const ensureReferralRewardRecorded = async/);
  assert.ok(callback.includes("AND status IN ('pending','approved','paid')"));
  assert.ok(callback.includes('LIMIT 1'));
  assert.match(callback, /Referral reward reconciliation required for completed top-up/);
});

test('Stripe session persistence failure does not release a reservation that may still be payable', () => {
  const sessionCreated = checkout.indexOf('stripeSessionCreated = true');
  const persistSession = checkout.indexOf('await persistStripeCheckoutSession(orderId, session.id);', sessionCreated);
  const catchStart = checkout.indexOf('} catch (error) {', persistSession);
  const cleanup = checkout.indexOf('if (orderId && !transactionOpen && !stripeSessionCreated)', catchStart);
  assert.ok(sessionCreated >= 0 && persistSession > sessionCreated && catchStart > persistSession);
  assert.ok(cleanup > catchStart);
  assert.ok(checkout.indexOf('Keep the reservation when Stripe returned a session') > catchStart);
});

test('admin referral code creation and updates enforce the fixed €0.07 reward', () => {
  const createStart = server.indexOf("app.post('/api/admin/referrals/codes'");
  const listStart = server.indexOf("app.get('/api/admin/referrals'", createStart);
  const updateStart = server.indexOf("app.patch('/api/admin/referrals/codes/:code'");
  const pageStart = server.indexOf("app.get('/admin-dtone-check'", updateStart);
  const createRoute = createStart >= 0 && listStart > createStart ? server.slice(createStart, listStart) : '';
  const updateRoute = updateStart >= 0 && pageStart > updateStart ? server.slice(updateStart, pageStart) : '';
  assert.notEqual(createStart, -1);
  assert.notEqual(updateStart, -1);
  assert.match(createRoute, /rewardEurCents !== 7/);
  assert.match(createRoute, /fixed at €0\.07/);
  assert.match(updateRoute, /reward !== 7/);
  assert.match(updateRoute, /fixed at €0\.07/);
  assert.match(createRoute, /VALUES \(\$1,\$2,\$3,\$4,\$5,FALSE\)/);
});


test('admin page creates opaque referral links without manual codes and supports revocation', () => {
  const pageStart = server.indexOf("app.get('/admin-dtone-check'");
  const pageEnd = server.indexOf('`);\n});', pageStart);
  const page = pageStart >= 0 && pageEnd > pageStart ? server.slice(pageStart, pageEnd) : '';
  assert.ok(pageStart >= 0);
  assert.match(page, /id="createReferralLink"/);
  assert.doesNotMatch(page, /id="referralCode"/);
  assert.match(page, /id="loadReferralReport"/);
  assert.match(page, /id="referralReport"/);
  assert.ok(page.includes('/api/admin/referrals/links'));
  assert.ok(page.includes('/api/admin/referrals'));
  assert.match(page, /maxRewards/);
  assert.match(page, /shown only once/);
  assert.ok(page.includes("'/api/admin/referrals/links/'+encodeURIComponent(ref.code)+'/revoke'"));
});


test('admin referral code deletion requires admin auth and archives codes with any history', () => {
  const start = server.indexOf("app.delete('/api/admin/referrals/codes/:code'");
  const end = server.indexOf("app.get('/admin-dtone-check'", start);
  const route = start >= 0 && end > start ? server.slice(start, end) : '';
  assert.ok(start >= 0);
  assert.match(route, /requireAdmin/);
  assert.match(route, /BEGIN/);
  assert.match(route, /FOR UPDATE/);
  assert.match(route, /referral_attributions/);
  assert.match(route, /referral_ledger/);
  assert.match(route, /FROM orders WHERE referral_code = \$1/);
  assert.match(route, /if \(hasHistory\)/);
  assert.match(route, /SET active = FALSE/);
  assert.match(route, /DELETE FROM referral_codes WHERE code = \$1/);
  assert.match(route, /ROLLBACK/);
  assert.match(route, /client\.release\(\)/);
  assert.doesNotMatch(route, /DELETE FROM (referral_attributions|referral_ledger|orders)/);
});

test('referral admin page provides an explicit delete/archive action with history warning', () => {
  const pageStart = server.indexOf("app.get('/admin-dtone-check'");
  const pageEnd = server.indexOf('`);\n});', pageStart);
  const page = pageStart >= 0 && pageEnd > pageStart ? server.slice(pageStart, pageEnd) : '';
  assert.match(page, /Delete \/ archive code/);
  assert.match(page, /history exists, the code will only be disabled and history preserved/);
  assert.match(page, /method:'DELETE'/);
});


test('checkout leaves reward activation disabled until verified owner identity and callback integration are complete', () => {
  assert.match(checkout, /REFERRAL_IDENTITY_VERIFICATION_REQUIRED/);
  assert.doesNotMatch(checkout, /INSERT INTO referral_ledger|SET status = 'reserved'/);
  assert.doesNotMatch(checkout, /referralRewardCents|INSERT INTO referral_ledger/);
});

test('checkout permits guest payments and uses only optional verified Firebase identity for referral attribution', () => {
  assert.match(checkout, /optionalCheckoutFirebaseAuth/);
  assert.match(checkout, /req\.auth\?\.uid/);
  assert.match(checkout, /REFERRAL_IDENTITY_VERIFICATION_REQUIRED/);
  assert.match(checkout, /req\.body\?\.referralCode/);
  assert.match(checkout, /req\.body\?\.referralInstallId/);
  assert.match(checkout, /REFERRAL_IDENTITY_VERIFICATION_REQUIRED/);
  assert.doesNotMatch(checkout, /referralCode\s*=\s*req\.body|referralInstallId\s*=\s*req\.body/);
  assert.doesNotMatch(checkout, /INSERT INTO referral_ledger/);
});

