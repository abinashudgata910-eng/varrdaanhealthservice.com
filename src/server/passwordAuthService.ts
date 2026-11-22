import crypto from 'node:crypto';
import { evaluatePasswordStrength } from '../utils/passwordStrength.ts';
import { normalizeIndianPhone } from './whatsappService.ts';

function scryptAsync(
  password: string,
  salt: string,
  keylen: number,
  options: crypto.ScryptOptions
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, options, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

const SCRYPT_KEYLEN = 64;
const SCRYPT_COST = 16384;
const SCRYPT_BLOCK_SIZE = 8;
const SCRYPT_PARALLELIZATION = 1;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

export type AuthUserRole =
  | 'customer'
  | 'health_partner'
  | 'delivery_partner'
  | 'doctor'
  | 'admin';

const VALID_ROLES = new Set<AuthUserRole>([
  'customer',
  'health_partner',
  'delivery_partner',
  'doctor',
  'admin',
]);

interface FailedAttemptRecord {
  count: number;
  lockedUntilMs: number;
}

export interface PasswordAuthStatus {
  adminPasswordConfigured: boolean;
  adminClaimed: boolean;
  adminRequiresSetup: boolean;
  adminPhone: string;
}

export function normalizeAuthRole(raw: unknown): AuthUserRole | null {
  const value = String(raw || '').trim() as AuthUserRole;
  return VALID_ROLES.has(value) ? value : null;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_COST,
    r: SCRYPT_BLOCK_SIZE,
    p: SCRYPT_PARALLELIZATION,
  })) as Buffer;
  return `scrypt$${SCRYPT_COST}$${SCRYPT_BLOCK_SIZE}$${SCRYPT_PARALLELIZATION}$${salt}$${derived.toString('hex')}`;
}

export async function verifyPasswordHash(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = String(storedHash || '').split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, nStr, rStr, pStr, salt, expectedHex] = parts;
  const N = Number(nStr);
  const r = Number(rStr);
  const p = Number(pStr);
  if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p) || !salt || !expectedHex) {
    return false;
  }

  try {
    const derived = (await scryptAsync(password, salt, SCRYPT_KEYLEN, {
      N,
      r,
      p,
    })) as Buffer;
    const expected = Buffer.from(expectedHex, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function readConfiguredAdminPassword(
  env: Record<string, string | undefined>
): string | null {
  const raw = (env.ADMIN_PASSWORD || '').trim();
  if (!raw || raw.startsWith('YOUR_')) {
    return null;
  }
  return raw;
}

export function createPasswordAuthManager(
  envProvider: () => Record<string, string | undefined> = () => process.env
) {
  const userHashes = new Map<string, string>();
  const failedAttempts = new Map<string, FailedAttemptRecord>();
  let claimedAdminHash: string | null = null;
  let claimingAdminLock = false;

  // Precomputed dummy hash to equalize timing when account is missing
  const dummySalt = crypto.randomBytes(16).toString('hex');
  const dummyHashPromise = scryptAsync('VardaanDummy!2026', dummySalt, SCRYPT_KEYLEN, {
    N: SCRYPT_COST,
    r: SCRYPT_BLOCK_SIZE,
    p: SCRYPT_PARALLELIZATION,
  }).then(
    (buf) =>
      `scrypt$${SCRYPT_COST}$${SCRYPT_BLOCK_SIZE}$${SCRYPT_PARALLELIZATION}$${dummySalt}$${(buf as Buffer).toString('hex')}`
  );

  const getAdminPhone = (): string => {
    const env = envProvider();
    return normalizeIndianPhone(env.WHATSAPP_ADMIN_PHONE || '9861312048') || '9861312048';
  };

  const getStatus = (): PasswordAuthStatus => {
    const env = envProvider();
    const envAdminPwd = readConfiguredAdminPassword(env);
    const adminPasswordConfigured = Boolean(envAdminPwd);
    const adminClaimed = Boolean(claimedAdminHash);
    return {
      adminPasswordConfigured,
      adminClaimed,
      adminRequiresSetup: !adminPasswordConfigured && !adminClaimed,
      adminPhone: getAdminPhone(),
    };
  };

  const checkLockout = (
    key: string,
    nowMs: number
  ): { locked: false } | { locked: true; retryAfterSec: number } => {
    const rec = failedAttempts.get(key);
    if (!rec) return { locked: false };
    if (rec.lockedUntilMs > nowMs) {
      return {
        locked: true,
        retryAfterSec: Math.ceil((rec.lockedUntilMs - nowMs) / 1000),
      };
    }
    if (rec.lockedUntilMs > 0 && rec.lockedUntilMs <= nowMs) {
      failedAttempts.delete(key);
    }
    return { locked: false };
  };

  const recordFailure = (key: string, nowMs: number): void => {
    const prev = failedAttempts.get(key) || { count: 0, lockedUntilMs: 0 };
    const nextCount = prev.count + 1;
    failedAttempts.set(key, {
      count: nextCount,
      lockedUntilMs: nextCount >= MAX_FAILED_ATTEMPTS ? nowMs + LOCKOUT_WINDOW_MS : 0,
    });
  };

  const clearFailures = (key: string): void => {
    failedAttempts.delete(key);
  };

  const claimAdminPassword = async (
    phone10: string,
    password: string
  ): Promise<
    | { ok: true; phone: string }
    | { ok: false; status: number; error: string }
  > => {
    const env = envProvider();
    const adminPhone = getAdminPhone();

    if (readConfiguredAdminPassword(env) || claimedAdminHash || claimingAdminLock) {
      return {
        ok: false,
        status: 409,
        error:
          'Admin password is already configured. Please sign in with the Admin password.',
      };
    }

    if (phone10 !== adminPhone) {
      return {
        ok: false,
        status: 403,
        error: `Admin setup is restricted to the official Vardaan Health Admin number (+91 ${adminPhone}).`,
      };
    }

    const strength = evaluatePasswordStrength(password, phone10);
    if (!strength.isValid) {
      return {
        ok: false,
        status: 400,
        error: strength.errors[0] || 'Please choose a stronger Admin password.',
      };
    }

    claimingAdminLock = true;
    try {
      if (readConfiguredAdminPassword(envProvider()) || claimedAdminHash) {
        return {
          ok: false,
          status: 409,
          error: 'Admin password is already configured.',
        };
      }
      claimedAdminHash = await hashPassword(password);
      clearFailures(`admin:${adminPhone}`);
      return { ok: true, phone: adminPhone };
    } finally {
      claimingAdminLock = false;
    }
  };

  const registerUserPassword = async (
    role: AuthUserRole,
    phone10: string,
    password: string
  ): Promise<
    | { ok: true; phone: string; role: AuthUserRole }
    | { ok: false; status: number; error: string }
  > => {
    if (role === 'admin') {
      return {
        ok: false,
        status: 403,
        error: 'Admin accounts cannot self-register. Use Admin setup or ADMIN_PASSWORD.',
      };
    }

    const strength = evaluatePasswordStrength(password, phone10);
    if (!strength.isValid) {
      return {
        ok: false,
        status: 400,
        error: strength.errors[0] || 'Password does not meet strong password requirements.',
      };
    }

    const key = `${role}:${phone10}`;
    if (userHashes.has(key)) {
      return {
        ok: false,
        status: 409,
        error: 'An account with this role and mobile number already has a password. Please sign in instead.',
      };
    }

    const hash = await hashPassword(password);
    userHashes.set(key, hash);
    clearFailures(key);
    return { ok: true, phone: phone10, role };
  };

  const authenticateWithPassword = async (
    role: AuthUserRole,
    phone10: string,
    password: string,
    nowMs: number = Date.now()
  ): Promise<
    | { ok: true; phone: string; role: AuthUserRole }
    | {
        ok: false;
        status: number;
        error: string;
        retryAfterSec?: number;
        adminSetupRequired?: boolean;
      }
  > => {
    if (!password || password.length > 128) {
      return {
        ok: false,
        status: 400,
        error: 'Please enter your password.',
      };
    }

    const key = `${role}:${phone10}`;
    const lock = checkLockout(key, nowMs);
    if (lock.locked) {
      return {
        ok: false,
        status: 429,
        retryAfterSec: lock.retryAfterSec,
        error: `Too many failed login attempts. Try again in ${Math.ceil(lock.retryAfterSec / 60)} minute(s).`,
      };
    }

    if (role === 'admin') {
      const adminPhone = getAdminPhone();
      const envAdminPwd = readConfiguredAdminPassword(envProvider());

      if (!envAdminPwd && !claimedAdminHash) {
        return {
          ok: false,
          status: 409,
          adminSetupRequired: true,
          error:
            'Admin password is not configured yet. Set up your first-run Admin password below.',
        };
      }

      if (phone10 !== adminPhone) {
        recordFailure(key, nowMs);
        return {
          ok: false,
          status: 401,
          error: 'Invalid Admin mobile number or password.',
        };
      }

      // Configured process.env.ADMIN_PASSWORD always overrides any claimed fallback hash
      const valid = envAdminPwd
        ? timingSafeCompareStrings(password, envAdminPwd)
        : await verifyPasswordHash(password, claimedAdminHash!);

      if (!valid) {
        recordFailure(key, nowMs);
        return {
          ok: false,
          status: 401,
          error: 'Invalid Admin mobile number or password.',
        };
      }

      clearFailures(key);
      return { ok: true, phone: adminPhone, role: 'admin' };
    }

    const storedHash = userHashes.get(key);
    if (!storedHash) {
      // Constant-work verification against dummy hash to reduce timing side channels
      const dummyHash = await dummyHashPromise;
      await verifyPasswordHash(password, dummyHash);
      recordFailure(key, nowMs);
      return {
        ok: false,
        status: 401,
        error:
          'Invalid mobile number or password. If you have not set a password yet, use "New Registration" or sign in with WhatsApp OTP.',
      };
    }

    const valid = await verifyPasswordHash(password, storedHash);
    if (!valid) {
      recordFailure(key, nowMs);
      return {
        ok: false,
        status: 401,
        error: 'Invalid mobile number or password.',
      };
    }

    clearFailures(key);
    return { ok: true, phone: phone10, role };
  };

  const changePassword = async (
    role: AuthUserRole,
    phone10: string,
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: true } | { ok: false; status: number; error: string }> => {
    if (role === 'admin') {
      const envAdminPwd = readConfiguredAdminPassword(envProvider());
      if (envAdminPwd) {
        return {
          ok: false,
          status: 403,
          error:
            'Admin password is managed via Settings → Secrets (ADMIN_PASSWORD). Update it in your environment configuration.',
        };
      }
      if (!claimedAdminHash) {
        return {
          ok: false,
          status: 400,
          error: 'No claimed Admin password found.',
        };
      }
      const matches = await verifyPasswordHash(currentPassword, claimedAdminHash);
      if (!matches) {
        return {
          ok: false,
          status: 401,
          error: 'Current password is incorrect.',
        };
      }
      const strength = evaluatePasswordStrength(newPassword, phone10);
      if (!strength.isValid) {
        return {
          ok: false,
          status: 400,
          error: strength.errors[0] || 'New password is not strong enough.',
        };
      }
      if (timingSafeCompareStrings(currentPassword, newPassword)) {
        return {
          ok: false,
          status: 400,
          error: 'New password must be different from your current password.',
        };
      }
      claimedAdminHash = await hashPassword(newPassword);
      return { ok: true };
    }

    const key = `${role}:${phone10}`;
    const storedHash = userHashes.get(key);
    if (storedHash) {
      const matches = await verifyPasswordHash(currentPassword, storedHash);
      if (!matches) {
        return {
          ok: false,
          status: 401,
          error: 'Current password is incorrect.',
        };
      }
      if (timingSafeCompareStrings(currentPassword, newPassword)) {
        return {
          ok: false,
          status: 400,
          error: 'New password must be different from your current password.',
        };
      }
    }

    const strength = evaluatePasswordStrength(newPassword, phone10);
    if (!strength.isValid) {
      return {
        ok: false,
        status: 400,
        error: strength.errors[0] || 'New password is not strong enough.',
      };
    }

    userHashes.set(key, await hashPassword(newPassword));
    return { ok: true };
  };

  return {
    getStatus,
    claimAdminPassword,
    registerUserPassword,
    authenticateWithPassword,
    changePassword,
  };
}
