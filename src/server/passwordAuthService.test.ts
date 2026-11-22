import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluatePasswordStrength } from '../utils/passwordStrength.ts';
import {
  createPasswordAuthManager,
  hashPassword,
  verifyPasswordHash,
} from './passwordAuthService.ts';

test('evaluatePasswordStrength enforces length, character classes, no common words, and no phone number', () => {
  const weak = evaluatePasswordStrength('abc123');
  assert.equal(weak.isValid, false);
  assert.ok(weak.errors.length >= 3);

  const common = evaluatePasswordStrength('Password123!');
  assert.equal(common.isValid, false);
  assert.equal(common.checks.notCommon, false);

  const hasPhone = evaluatePasswordStrength('Care@9861312048', '9861312048');
  assert.equal(hasPhone.isValid, false);
  assert.equal(hasPhone.checks.notContainsPhone, false);

  const strong = evaluatePasswordStrength('VardaanCare#2026', '9861312048');
  assert.equal(strong.isValid, true);
  assert.equal(strong.label, 'Very Strong');
  assert.equal(strong.errors.length, 0);
});

test('scrypt hashPassword produces salted unique hashes and verifies constant-time matches', async () => {
  const h1 = await hashPassword('VardaanCare#2026');
  const h2 = await hashPassword('VardaanCare#2026');
  assert.notEqual(h1, h2);
  assert.equal(await verifyPasswordHash('VardaanCare#2026', h1), true);
  assert.equal(await verifyPasswordHash('WrongPass#2026', h1), false);
});

test('first-run Admin password claim locks once claimed and process.env.ADMIN_PASSWORD overrides it', async () => {
  let env: Record<string, string | undefined> = { WHATSAPP_ADMIN_PHONE: '9861312048' };
  const authMgr = createPasswordAuthManager(() => env);

  assert.equal(authMgr.getStatus().adminRequiresSetup, true);

  // Login before setup returns adminSetupRequired
  const beforeClaim = await authMgr.authenticateWithPassword(
    'admin',
    '9861312048',
    'VardaanAdmin#2026'
  );
  assert.equal(beforeClaim.ok, false);
  if (!beforeClaim.ok) {
    assert.equal(beforeClaim.adminSetupRequired, true);
  }

  // Wrong phone cannot claim admin
  const wrongPhoneClaim = await authMgr.claimAdminPassword(
    '9437122048',
    'VardaanAdmin#2026'
  );
  assert.equal(wrongPhoneClaim.ok, false);

  // Official admin phone claims strong password once
  const claimed = await authMgr.claimAdminPassword('9861312048', 'VardaanAdmin#2026');
  assert.equal(claimed.ok, true);
  assert.equal(authMgr.getStatus().adminRequiresSetup, false);
  assert.equal(authMgr.getStatus().adminClaimed, true);

  // Second claim is rejected (409 Conflict)
  const secondClaim = await authMgr.claimAdminPassword('9861312048', 'AnotherStrong#99');
  assert.equal(secondClaim.ok, false);
  if (!secondClaim.ok) {
    assert.equal(secondClaim.status, 409);
  }

  // Claimed password authenticates
  const loginOk = await authMgr.authenticateWithPassword(
    'admin',
    '9861312048',
    'VardaanAdmin#2026'
  );
  assert.equal(loginOk.ok, true);

  // Configured ADMIN_PASSWORD overrides claimed fallback hash
  env = {
    WHATSAPP_ADMIN_PHONE: '9861312048',
    ADMIN_PASSWORD: 'EnvOverride!Secure99',
  };
  const oldFails = await authMgr.authenticateWithPassword(
    'admin',
    '9861312048',
    'VardaanAdmin#2026'
  );
  assert.equal(oldFails.ok, false);

  const envOk = await authMgr.authenticateWithPassword(
    'admin',
    '9861312048',
    'EnvOverride!Secure99'
  );
  assert.equal(envOk.ok, true);
});

test('user password registration, brute-force lockout, and password rotation work securely', async () => {
  const authMgr = createPasswordAuthManager(() => ({}));
  const t0 = 1_700_000_000_000;

  // Admin self-registration is blocked
  const adminSelfReg = await authMgr.registerUserPassword(
    'admin',
    '9861312048',
    'VardaanCare#2026'
  );
  assert.equal(adminSelfReg.ok, false);

  // Customer registration with strong password succeeds
  const reg = await authMgr.registerUserPassword(
    'customer',
    '9437001122',
    'PatientSafe#2026'
  );
  assert.equal(reg.ok, true);

  // Duplicate registration blocked
  const dup = await authMgr.registerUserPassword(
    'customer',
    '9437001122',
    'AnotherSafe#2026'
  );
  assert.equal(dup.ok, false);

  // 5 failed attempts trigger 15-minute lockout
  for (let i = 0; i < 5; i += 1) {
    const fail = await authMgr.authenticateWithPassword(
      'customer',
      '9437001122',
      'WrongPass#9999',
      t0 + i * 1000
    );
    assert.equal(fail.ok, false);
  }
  const locked = await authMgr.authenticateWithPassword(
    'customer',
    '9437001122',
    'PatientSafe#2026',
    t0 + 10_000
  );
  assert.equal(locked.ok, false);
  if (!locked.ok) {
    assert.equal(locked.status, 429);
  }

  // After lockout expires, valid password logs in
  const unlocked = await authMgr.authenticateWithPassword(
    'customer',
    '9437001122',
    'PatientSafe#2026',
    t0 + 16 * 60 * 1000
  );
  assert.equal(unlocked.ok, true);

  // Password rotation updates hash
  const rotated = await authMgr.changePassword(
    'customer',
    '9437001122',
    'PatientSafe#2026',
    'RotatedStrong!2027'
  );
  assert.equal(rotated.ok, true);

  const newLogin = await authMgr.authenticateWithPassword(
    'customer',
    '9437001122',
    'RotatedStrong!2027',
    t0 + 17 * 60 * 1000
  );
  assert.equal(newLogin.ok, true);
});
