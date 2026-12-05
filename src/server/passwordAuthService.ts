import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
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
const FORGOT_PASSWORD_COOLDOWN_MS = 60 * 1000;
const FORGOT_PASSWORD_WINDOW_MS = 15 * 60 * 1000;
const FORGOT_PASSWORD_MAX_PER_WINDOW = 3;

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

const TEMP_UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const TEMP_LOWER = 'abcdefghijkmnopqrstuvwxyz';
const TEMP_DIGITS = '23456789';
const TEMP_SYMBOLS = '@#$%&*!';

function pickRandomChar(alphabet: string): string {
  return alphabet[crypto.randomInt(0, alphabet.length)];
}

/**
 * Generates a cryptographically random 12-character password guaranteed to satisfy
 * Vardaan's strong password policy (uppercase, lowercase, digit, symbol, no phone match).
 */
export function generateStrongTemporaryPassword(phone10?: string): string {
  const all = `${TEMP_UPPER}${TEMP_LOWER}${TEMP_DIGITS}${TEMP_SYMBOLS}`;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const chars: string[] = [
      pickRandomChar(TEMP_UPPER),
      pickRandomChar(TEMP_UPPER),
      pickRandomChar(TEMP_LOWER),
      pickRandomChar(TEMP_LOWER),
      pickRandomChar(TEMP_DIGITS),
      pickRandomChar(TEMP_DIGITS),
      pickRandomChar(TEMP_SYMBOLS),
      pickRandomChar(TEMP_SYMBOLS),
    ];
    while (chars.length < 12) {
      chars.push(pickRandomChar(all));
    }
    // Cryptographic Fisher-Yates shuffle
    for (let i = chars.length - 1; i > 0; i -= 1) {
      const j = crypto.randomInt(0, i + 1);
      const tmp = chars[i];
      chars[i] = chars[j];
      chars[j] = tmp;
    }
    const candidate = chars.join('');
    if (evaluatePasswordStrength(candidate, phone10).isValid) {
      return candidate;
    }
  }
  return `Vh#${crypto.randomBytes(5).toString('hex')}A9!`;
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

interface PersistedHashStore {
  version: 1;
  claimedAdminHash: string | null;
  userHashes: Record<string, string>;
}

interface PasswordAuthManagerOptions {
  hashStorePath?: string;
}

export function createPasswordAuthManager(
  envProvider: () => Record<string, string | undefined> = () => process.env,
  options?: PasswordAuthManagerOptions
) {
  const userHashes = new Map<string, string>();
  const failedAttempts = new Map<string, FailedAttemptRecord>();
  const forgotResetHistory = new Map<string, number[]>();
  let claimedAdminHash: string | null = null;
  let claimingAdminLock = false;

  const hashStorePath = options?.hashStorePath
    ? path.resolve(options.hashStorePath)
    : null;

  // Load persisted salted scrypt hashes (never plaintext) so registered devices survive server restarts
  if (hashStorePath && fs.existsSync(hashStorePath)) {
    try {
      const raw = fs.readFileSync(hashStorePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedHashStore>;
      if (typeof parsed.claimedAdminHash === 'string' && parsed.claimedAdminHash.startsWith('scrypt$')) {
        claimedAdminHash = parsed.claimedAdminHash;
      }
      if (parsed.userHashes && typeof parsed.userHashes === 'object') {
        for (const [k, v] of Object.entries(parsed.userHashes)) {
          if (typeof v === 'string' && v.startsWith('scrypt$')) {
            userHashes.set(k, v);
          }
        }
      }
    } catch {
      // Ignore malformed store and start fresh
    }
  }

  const persistHashes = (): void => {
    if (!hashStorePath) return;
    try {
      const dir = path.dirname(hashStorePath);
      fs.mkdirSync(dir, { recursive: true });
      const payload: PersistedHashStore = {
        version: 1,
        claimedAdminHash,
        userHashes: Object.fromEntries(userHashes.entries()),
      };
      const tmpPath = `${hashStorePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), { mode: 0o600 });
      fs.renameSync(tmpPath, hashStorePath);
    } catch {
      // Non-fatal on read-only environments
    }
  };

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
      persistHashes();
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
    persistHashes();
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
    if (storedHash) {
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
    }

    // Returning user helper: if a Customer, Health Partner, Delivery Partner, or Doctor
    // registered in the past and tries to sign in with their exact registered phone + password
    // while another non-admin role tab is selected, verify against their registered non-admin
    // role(s) and sign them directly into their real registered role. Never auto-escalates to Admin.
    const fallbackRoles: AuthUserRole[] = [
      'customer',
      'health_partner',
      'delivery_partner',
      'doctor',
    ].filter((r): r is AuthUserRole => r !== role);

    for (const candidateRole of fallbackRoles) {
      const candidateKey = `${candidateRole}:${phone10}`;
      const candidateHash = userHashes.get(candidateKey);
      if (!candidateHash) continue;

      const candidateLockout = checkLockout(candidateKey, nowMs);
      if (candidateLockout.locked) {
        return {
          ok: false,
          status: 429,
          retryAfterSec: candidateLockout.retryAfterSec,
          error: `Too many failed sign-in attempts. Please wait ${Math.ceil(
            candidateLockout.retryAfterSec / 60
          )} minute(s) before trying again.`,
        };
      }

      const valid = await verifyPasswordHash(password, candidateHash);
      if (valid) {
        clearFailures(key);
        clearFailures(candidateKey);
        return { ok: true, phone: phone10, role: candidateRole };
      }

      recordFailure(candidateKey, nowMs);
      return {
        ok: false,
        status: 401,
        error: 'Invalid mobile number or password.',
      };
    }

    // Constant-work verification against dummy hash to reduce timing side channels
    const dummyHash = await dummyHashPromise;
    await verifyPasswordHash(password, dummyHash);
    recordFailure(key, nowMs);
    return {
      ok: false,
      status: 401,
      error:
        'Invalid mobile number or password. If you are new, use "New Registration", or use "Forgot Password" to receive a reset password on WhatsApp.',
    };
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
      persistHashes();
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
    persistHashes();
    return { ok: true };
  };

  /**
   * Generates a strong temporary password and delivers it directly to the user's WhatsApp.
   * Commits the new salted scrypt hash ONLY when WhatsApp delivery succeeds so a failed
   * delivery never locks the user out of their existing password.
   */
  const resetPasswordWithWhatsAppDelivery = async (
    role: AuthUserRole,
    phone10: string,
    deliverViaWhatsApp: (
      tempPassword: string
    ) => Promise<{ ok: true; messageId?: string } | { ok: false; error: string }>,
    nowMs: number = Date.now()
  ): Promise<
    | { ok: true; phone: string; role: AuthUserRole; messageId?: string }
    | { ok: false; status: number; error: string; retryAfterSec?: number }
  > => {
    const key = `${role}:${phone10}`;
    const recent = (forgotResetHistory.get(key) || []).filter(
      (ts) => nowMs - ts < FORGOT_PASSWORD_WINDOW_MS
    );

    if (recent.length > 0) {
      const lastMs = recent[recent.length - 1];
      const elapsed = nowMs - lastMs;
      if (elapsed < FORGOT_PASSWORD_COOLDOWN_MS) {
        const retryAfterSec = Math.ceil((FORGOT_PASSWORD_COOLDOWN_MS - elapsed) / 1000);
        return {
          ok: false,
          status: 429,
          retryAfterSec,
          error: `Please wait ${retryAfterSec}s before requesting another password reset on WhatsApp.`,
        };
      }
    }

    if (recent.length >= FORGOT_PASSWORD_MAX_PER_WINDOW) {
      return {
        ok: false,
        status: 429,
        error:
          'Too many password reset requests for this mobile number. Please wait 15 minutes and try again.',
      };
    }

    if (role === 'admin') {
      const envAdminPwd = readConfiguredAdminPassword(envProvider());
      const adminPhone = getAdminPhone();
      if (envAdminPwd) {
        return {
          ok: false,
          status: 403,
          error:
            'Admin password is managed via Settings → Secrets (ADMIN_PASSWORD) and cannot be reset over WhatsApp.',
        };
      }
      if (phone10 !== adminPhone) {
        return {
          ok: false,
          status: 403,
          error: `Admin password reset is restricted to the official Admin WhatsApp number (+91 ${adminPhone}).`,
        };
      }
      if (!claimedAdminHash) {
        return {
          ok: false,
          status: 404,
          error:
            'No Admin password has been claimed yet. Set up your first-run Admin password directly on the Admin tab.',
        };
      }
    } else if (!userHashes.has(key)) {
      return {
        ok: false,
        status: 404,
        error:
          'No registered password account was found for this role and mobile number. Please use "New Registration" first.',
      };
    }

    const tempPassword = generateStrongTemporaryPassword(phone10);
    const delivery = await deliverViaWhatsApp(tempPassword);
    if (!delivery.ok) {
      return {
        ok: false,
        status: 502,
        error: `Could not deliver password on WhatsApp: ${delivery.error}. Your previous password remains unchanged.`,
      };
    }

    const nextHash = await hashPassword(tempPassword);
    if (role === 'admin') {
      claimedAdminHash = nextHash;
    } else {
      userHashes.set(key, nextHash);
    }
    persistHashes();
    clearFailures(key);
    forgotResetHistory.set(key, [...recent, nowMs]);

    return {
      ok: true,
      phone: phone10,
      role,
      messageId: delivery.messageId,
    };
  };

  return {
    getStatus,
    claimAdminPassword,
    registerUserPassword,
    authenticateWithPassword,
    changePassword,
    resetPasswordWithWhatsAppDelivery,
  };
}
