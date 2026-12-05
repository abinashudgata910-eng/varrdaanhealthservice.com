import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createPasswordAuthManager,
  normalizeAuthRole,
  type AuthUserRole,
} from './src/server/passwordAuthService.ts';
import {
  buildForgotPasswordWhatsAppMessage,
  buildWhatsAppNotificationText,
  createWhatsAppOtpManager,
  normalizeIndianPhone,
  readWhatsAppProviderStatus,
  resolveWhatsAppProviderConfig,
  sendWhatsAppTextViaProvider,
  SESSION_TTL_SECONDS,
  type WhatsAppNotificationEvent,
  type WhatsAppProvider,
} from './src/server/whatsappService.ts';
import {
  extractIndianPincodeFromAddressComponents,
  isValidCoordinatePair,
} from './src/utils/mapsHelpers.ts';
import { createVardaanStore } from './src/server/vardaanStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readCliArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  const prefixed = process.argv.find((arg) => arg.startsWith(`${flag}=`));
  return prefixed ? prefixed.slice(flag.length + 1) : undefined;
}

const PORT = Number(readCliArg('--port') || process.env.PORT) || 3000;
const HOST = readCliArg('--host') || '0.0.0.0';
const DIST_DIR = path.resolve(__dirname, 'dist');
const HAS_DIST_BUILD = fs.existsSync(path.join(DIST_DIR, 'index.html'));
const IS_PROD =
  process.env.NODE_ENV === 'production' ||
  (process.env.npm_lifecycle_event === 'start' && HAS_DIST_BUILD);
const CANONICAL_SITE_URL = 'https://vardaanhealthservice.com';
const SESSION_COOKIE_NAME = 'vardaan_session';
const DATA_DIR = path.resolve(__dirname, '.data');
const AUTH_HASH_STORE_PATH = path.join(DATA_DIR, 'auth-hashes.json');
const SESSION_KEY_STORE_PATH = path.join(DATA_DIR, 'session-key');
const VARDAAN_STORE_PATH = path.join(DATA_DIR, 'vardaan-store.json');

function resolvePersistentSessionSecret(): string {
  const fromEnv = (process.env.WHATSAPP_SESSION_SECRET || '').trim();
  if (fromEnv && !fromEnv.startsWith('YOUR_') && fromEnv.length >= 16) {
    return fromEnv;
  }
  try {
    if (fs.existsSync(SESSION_KEY_STORE_PATH)) {
      const existing = fs.readFileSync(SESSION_KEY_STORE_PATH, 'utf8').trim();
      if (existing.length >= 32) {
        return existing;
      }
    }
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_KEY_STORE_PATH, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const sessionSigner = createWhatsAppOtpManager(resolvePersistentSessionSecret());
const passwordAuth = createPasswordAuthManager(() => process.env, {
  hashStorePath: AUTH_HASH_STORE_PATH,
});
const vardaanStore = createVardaanStore({ storePath: VARDAAN_STORE_PATH });
const rateBuckets = new Map<string, number[]>();

const ROLE_DISPLAY_LABELS: Record<AuthUserRole, string> = {
  customer: 'Customer',
  health_partner: 'Health Partner',
  delivery_partner: 'Delivery Partner',
  doctor: 'Doctor',
  admin: 'Admin',
};

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= maxRequests) {
    return false;
  }
  recent.push(now);
  rateBuckets.set(key, recent);
  return true;
}

function extractBearerToken(authHeader: string | undefined): string {
  const raw = String(authHeader || '');
  return raw.startsWith('Bearer ') ? raw.slice(7).trim() : '';
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  const raw = String(cookieHeader || '');
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function isHttpsRequest(req: express.Request): boolean {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return Boolean(req.secure || forwardedProto === 'https');
}

function setSessionCookie(
  req: express.Request,
  res: express.Response,
  token: string
): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: express.Request, res: express.Response): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function isSameOriginRequest(req: express.Request): boolean {
  const originHeader = String(req.headers.origin || '').trim();
  if (!originHeader) return true;
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (!hostHeader) return true;
  try {
    const originUrl = new URL(originHeader);
    return originUrl.host.toLowerCase() === hostHeader;
  } catch {
    return false;
  }
}

function resolveRequestSession(req: express.Request): {
  token: string;
  viaCookie: boolean;
  session: ReturnType<typeof sessionSigner.verifySessionToken>;
} {
  const bearer = extractBearerToken(req.headers.authorization);
  if (bearer) {
    return {
      token: bearer,
      viaCookie: false,
      session: sessionSigner.verifySessionToken(bearer),
    };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME] || '';
  if (cookieToken) {
    return {
      token: cookieToken,
      viaCookie: true,
      session: sessionSigner.verifySessionToken(cookieToken),
    };
  }
  return { token: '', viaCookie: false, session: null };
}

function resolvePublicSiteBase(): string {
  const raw = (process.env.APP_URL || '').trim();
  if (
    raw &&
    !raw.startsWith('MY_') &&
    /^https?:\/\/[a-zA-Z0-9.-]+(?::\d+)?$/.test(raw.replace(/\/+$/, ''))
  ) {
    return raw.replace(/\/+$/, '');
  }
  return CANONICAL_SITE_URL;
}

function resolveGoogleMapsApiKey(): string {
  const candidates = [
    process.env.VITE_GOOGLE_MAPS_API_KEY,
    process.env.GOOGLE_MAPS_PLATFORM_API_KEY,
    process.env.GOOGLE_MAPS_API_KEY,
  ];
  for (const candidate of candidates) {
    const clean = String(candidate || '').trim();
    if (clean && !clean.startsWith('YOUR_') && !clean.startsWith('MY_')) {
      return clean;
    }
  }
  return '';
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  // =========================================================================
  // Search Engine Crawlability Routes (robots.txt & sitemap.xml)
  // =========================================================================

  app.get('/robots.txt', (_req, res) => {
    const siteBase = resolvePublicSiteBase();
    res.type('text/plain; charset=utf-8').send(
      `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${siteBase}/sitemap.xml\n`
    );
  });

  app.get('/sitemap.xml', (_req, res) => {
    const siteBase = resolvePublicSiteBase();
    const urls = [
      { loc: `${siteBase}/`, changefreq: 'daily', priority: '1.0' },
      { loc: `${siteBase}/book`, changefreq: 'daily', priority: '0.9' },
      { loc: `${siteBase}/portal`, changefreq: 'weekly', priority: '0.8' },
      { loc: `${siteBase}/contact`, changefreq: 'monthly', priority: '0.7' },
      { loc: `${siteBase}/privacy`, changefreq: 'monthly', priority: '0.5' },
    ];
    const xml =
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      urls
        .map(
          (u) =>
            `  <url>\n    <loc>${u.loc}</loc>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
        )
        .join('\n') +
      `\n</urlset>\n`;
    res.type('application/xml; charset=utf-8').send(xml);
  });

  // =========================================================================
  // Play Store (TWA / App Links) & App Store (Universal Links) Domain Proofs
  // =========================================================================

  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const filePath = path.resolve(
      __dirname,
      'public',
      '.well-known',
      'assetlinks.json'
    );
    if (fs.existsSync(filePath)) {
      res.type('application/json; charset=utf-8').sendFile(filePath);
    } else {
      res.status(404).json({ error: 'assetlinks.json not found' });
    }
  });

  app.get('/.well-known/apple-app-site-association', (_req, res) => {
    const filePath = path.resolve(
      __dirname,
      'public',
      '.well-known',
      'apple-app-site-association'
    );
    if (fs.existsSync(filePath)) {
      res.type('application/json; charset=utf-8').sendFile(filePath);
    } else {
      res.status(404).json({ error: 'apple-app-site-association not found' });
    }
  });

  // =========================================================================
  // Google Maps Platform Config & Reverse Geocoding REST Proxy (No CORS / Zero Legacy JS)
  // =========================================================================

  app.get('/api/maps/config', (_req, res) => {
    const apiKey = resolveGoogleMapsApiKey();
    res.json({
      configured: Boolean(apiKey),
      apiKey: apiKey || null,
    });
  });

  app.get('/api/maps/reverse-geocode', async (req, res) => {
    if (!checkRateLimit(`maps-revgeo:${req.ip || 'unknown'}`, 40, 10 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        quotaExceeded: true,
        error: 'Too many location lookups. Please wait a moment and try again.',
      });
      return;
    }

    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!isValidCoordinatePair(lat, lng)) {
      res.status(400).json({ ok: false, error: 'Invalid latitude or longitude.' });
      return;
    }

    const apiKey = resolveGoogleMapsApiKey();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        error: 'Google Maps API key is not configured on the server.',
      });
      return;
    }

    try {
      const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
      url.searchParams.set('latlng', `${lat.toFixed(6)},${lng.toFixed(6)}`);
      url.searchParams.set('language', 'en');
      url.searchParams.set('region', 'in');
      url.searchParams.set('key', apiKey);

      const upstream = await fetch(url.toString());
      const payload = (await upstream.json().catch(() => null)) as {
        status?: string;
        error_message?: string;
        results?: Array<{
          formatted_address?: string;
          address_components?: Array<{
            long_name?: string;
            short_name?: string;
            types?: string[];
          }>;
        }>;
      } | null;

      if (
        upstream.status === 429 ||
        payload?.status === 'OVER_QUERY_LIMIT' ||
        payload?.status === 'OVER_DAILY_LIMIT'
      ) {
        res.status(429).json({
          ok: false,
          quotaExceeded: true,
          error: 'Google Maps Platform quota reached.',
        });
        return;
      }

      const first = payload?.results?.[0];
      if (!first?.formatted_address) {
        res.json({
          ok: false,
          error: 'No street address found for this pin. Please enter your address manually.',
        });
        return;
      }

      const pincode = extractIndianPincodeFromAddressComponents(
        first.address_components,
        first.formatted_address
      );
      const neighborhoodComp = first.address_components?.find(
        (c) =>
          c.types?.includes('sublocality_level_1') ||
          c.types?.includes('neighborhood') ||
          c.types?.includes('locality')
      );

      res.json({
        ok: true,
        formattedAddress: first.formatted_address,
        pincode,
        placeName: neighborhoodComp?.long_name || '',
      });
    } catch {
      res.status(502).json({
        ok: false,
        error: 'Unable to reach Google Maps Geocoding service right now.',
      });
    }
  });

  // =========================================================================
  // Strong Password Authentication Routes (scrypt + HMAC-SHA256 Bearer Token)
  // =========================================================================

  app.get('/api/auth/status', (_req, res) => {
    res.json(passwordAuth.getStatus());
  });

  // Restore active persistent device session from HttpOnly cookie (stays active until explicit Sign Out)
  app.get('/api/auth/session', (req, res) => {
    const { token, session } = resolveRequestSession(req);
    if (!session) {
      res.json({ authenticated: false });
      return;
    }
    const role = normalizeAuthRole(session.role);
    if (!role) {
      res.json({ authenticated: false });
      return;
    }
    const storedUser = vardaanStore.findUserByRoleAndPhone(role, session.phone) || null;
    res.json({
      authenticated: true,
      phone: session.phone,
      role,
      authMethod: session.authMethod || 'password',
      sessionToken: token,
      user: storedUser,
    });
  });

  // Explicit Sign Out — clears the persistent HttpOnly session cookie on this device
  app.post('/api/auth/logout', (req, res) => {
    if (!isSameOriginRequest(req)) {
      res.status(403).json({ ok: false, error: 'Invalid request origin.' });
      return;
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // One-time atomic first-run Admin password claim (locks itself once claimed or when ADMIN_PASSWORD env is set)
  app.post('/api/auth/admin/claim', async (req, res) => {
    if (!checkRateLimit(`admin-claim:${req.ip || 'unknown'}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many setup attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const phone = normalizeIndianPhone(req.body?.phone);
    const password = String(req.body?.password || '');
    if (!phone) {
      res.status(400).json({
        ok: false,
        error: 'Enter the valid 10-digit Indian Admin mobile number.',
      });
      return;
    }

    const result = await passwordAuth.claimAdminPassword(phone, password);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }

    const nowMs = Date.now();
    const sessionToken = sessionSigner.signSessionToken(result.phone, nowMs, 'meta', {
      role: 'admin',
      authMethod: 'password',
    });
    setSessionCookie(req, res, sessionToken);

    const adminProfile = vardaanStore.findUserByRoleAndPhone('admin', result.phone) || null;
    res.json({
      ok: true,
      phone: result.phone,
      role: 'admin',
      authMethod: 'password',
      verifiedAtMs: nowMs,
      sessionToken,
      user: adminProfile,
    });
  });

  // Register a strong password for Customer, Doctor, Health Partner, or Delivery Partner
  app.post('/api/auth/register', async (req, res) => {
    if (!checkRateLimit(`pw-reg:${req.ip || 'unknown'}`, 20, 15 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many registration attempts. Please try again later.',
      });
      return;
    }

    const role = normalizeAuthRole(req.body?.role);
    const phone = normalizeIndianPhone(req.body?.phone);
    const password = String(req.body?.password || '');

    if (!role) {
      res.status(400).json({ ok: false, error: 'Invalid account role.' });
      return;
    }
    if (!phone) {
      res.status(400).json({
        ok: false,
        error: 'Please enter a valid 10-digit Indian mobile number starting with 6–9.',
      });
      return;
    }

    const result = await passwordAuth.registerUserPassword(role, phone, password);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }

    const nowMs = Date.now();
    const sessionToken = sessionSigner.signSessionToken(result.phone, nowMs, 'meta', {
      role: result.role,
      authMethod: 'password',
    });
    setSessionCookie(req, res, sessionToken);

    res.json({
      ok: true,
      phone: result.phone,
      role: result.role,
      authMethod: 'password',
      verifiedAtMs: nowMs,
      sessionToken,
    });
  });

  // Authenticate any role (Customer, Partner, Doctor, Admin) with mobile + strong password
  app.post('/api/auth/login', async (req, res) => {
    if (!checkRateLimit(`pw-login:${req.ip || 'unknown'}`, 30, 15 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many login attempts from this network. Please wait a few minutes.',
      });
      return;
    }

    const role = normalizeAuthRole(req.body?.role);
    const phone = normalizeIndianPhone(req.body?.phone);
    const password = String(req.body?.password || '');

    if (!role) {
      res.status(400).json({ ok: false, error: 'Invalid account role.' });
      return;
    }
    if (!phone) {
      res.status(400).json({
        ok: false,
        error: 'Please enter a valid 10-digit Indian mobile number starting with 6–9.',
      });
      return;
    }

    const result = await passwordAuth.authenticateWithPassword(role, phone, password);
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        error: result.error,
        retryAfterSec: result.retryAfterSec,
        adminSetupRequired: result.adminSetupRequired,
      });
      return;
    }

    const nowMs = Date.now();
    const sessionToken = sessionSigner.signSessionToken(result.phone, nowMs, 'meta', {
      role: result.role,
      authMethod: 'password',
    });
    setSessionCookie(req, res, sessionToken);

    const storedUser = vardaanStore.findUserByRoleAndPhone(result.role, result.phone) || null;
    res.json({
      ok: true,
      phone: result.phone,
      role: result.role,
      authMethod: 'password',
      verifiedAtMs: nowMs,
      sessionToken,
      user: storedUser,
    });
  });

  // Forgot Password — generates a new strong temporary password and sends it directly to the user's WhatsApp
  app.post('/api/auth/forgot-password', async (req, res) => {
    if (!checkRateLimit(`forgot-pw:${req.ip || 'unknown'}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many password recovery attempts. Please wait a few minutes.',
      });
      return;
    }

    const role = normalizeAuthRole(req.body?.role);
    const phone = normalizeIndianPhone(req.body?.phone);
    if (!role) {
      res.status(400).json({ ok: false, error: 'Please select a valid account role.' });
      return;
    }
    if (!phone) {
      res.status(400).json({
        ok: false,
        error: 'Please enter your registered 10-digit Indian WhatsApp mobile number.',
      });
      return;
    }

    const whatsappConfig = resolveWhatsAppProviderConfig(process.env);
    const statusInfo = readWhatsAppProviderStatus(process.env);
    if (!whatsappConfig) {
      res.status(503).json({
        ok: false,
        configured: false,
        adminWhatsAppPhone: statusInfo.adminPhone,
        error:
          'Automated WhatsApp password delivery requires Meta WhatsApp Cloud API or Twilio WhatsApp credentials in Settings → Secrets. You can tap the button below to request an instant manual reset on Vardaan WhatsApp Support.',
      });
      return;
    }

    const roleLabel = ROLE_DISPLAY_LABELS[role] || 'Account';
    const resetResult = await passwordAuth.resetPasswordWithWhatsAppDelivery(
      role,
      phone,
      async (temporaryPassword) => {
        const messageText = buildForgotPasswordWhatsAppMessage(
          roleLabel,
          phone,
          temporaryPassword
        );
        return sendWhatsAppTextViaProvider(whatsappConfig, phone, messageText);
      }
    );

    if (!resetResult.ok) {
      res.status(resetResult.status).json({
        ok: false,
        configured: true,
        retryAfterSec: resetResult.retryAfterSec,
        error: resetResult.error,
      });
      return;
    }

    const maskedPhone = `+91 ${phone.slice(0, 2)}******${phone.slice(-2)}`;
    res.json({
      ok: true,
      configured: true,
      deliveredViaWhatsApp: true,
      provider: whatsappConfig.provider,
      maskedPhone,
      message: `A new strong password has been sent directly to your WhatsApp (${maskedPhone}). Sign in with it now and update it anytime from your portal.`,
    });
  });

  // Authenticated password rotation (accepts Bearer token or HttpOnly session cookie)
  app.post('/api/auth/change-password', async (req, res) => {
    const { viaCookie, session } = resolveRequestSession(req);
    if (viaCookie && !isSameOriginRequest(req)) {
      res.status(403).json({ ok: false, error: 'Invalid request origin.' });
      return;
    }
    if (!session) {
      res.status(401).json({
        ok: false,
        error: 'Active sign-in session required to change password.',
      });
      return;
    }

    const role = normalizeAuthRole(session.role);
    if (!role) {
      res.status(400).json({
        ok: false,
        error: 'Unable to determine account role for this session.',
      });
      return;
    }

    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    const result = await passwordAuth.changePassword(
      role,
      session.phone,
      currentPassword,
      newPassword
    );
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }

    res.json({ ok: true });
  });

  // =========================================================================
  // Cross-Device Persistent State Sync, Partner Approvals, Dispatch & Settlements
  // =========================================================================

  // Role-scoped state sync:
  // - Admin: all users (pending partners/doctors sorted first), all requests, all settlements
  // - Partner/Doctor: own profile + eligible open broadcast & own accepted requests + own settlements
  // - Customer: own profile + own requests + own settlements
  // - Unauthenticated: aggregate non-PII counts only
  app.get('/api/state/sync', (req, res) => {
    const { session } = resolveRequestSession(req);
    const role = session ? normalizeAuthRole(session.role) : null;
    const scoped = vardaanStore.getScopedStateForSession(
      session && role ? { role, phone: session.phone } : null
    );
    res.json({ ok: true, ...scoped });
  });

  // Register / update the authenticated caller's own profile (forces 'pending' for partners & doctors)
  app.post('/api/users/profile', (req, res) => {
    const { viaCookie, session } = resolveRequestSession(req);
    if (viaCookie && !isSameOriginRequest(req)) {
      res.status(403).json({ ok: false, error: 'Invalid request origin.' });
      return;
    }
    if (!session) {
      res.status(401).json({ ok: false, error: 'Sign-in session required to save profile.' });
      return;
    }
    const role = normalizeAuthRole(session.role);
    if (!role) {
      res.status(400).json({ ok: false, error: 'Invalid session role.' });
      return;
    }
    const result = vardaanStore.upsertAuthenticatedUserProfile(
      role,
      session.phone,
      req.body || {}
    );
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.status(result.status).json({ ok: true, user: result.data });
  });

  // Admin-only partner/doctor approval, rejection, termination, or reactivation
  app.patch('/api/admin/users/:uid/status', (req, res) => {
    const { viaCookie, session } = resolveRequestSession(req);
    if (viaCookie && !isSameOriginRequest(req)) {
      res.status(403).json({ ok: false, error: 'Invalid request origin.' });
      return;
    }
    const role = session ? normalizeAuthRole(session.role) : null;
    if (!session || role !== 'admin') {
      res.status(403).json({ ok: false, error: 'Admin authorization required.' });
      return;
    }
    const uid = String(req.params.uid || '').trim();
    const status = req.body?.status;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const result = vardaanStore.updatePartnerStatusByAdmin(uid, status, reason);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, user: result.data });
  });

  // Create a 1-hour care request (broadcasts to matching approved partners/departmental doctors & Admin)
  app.post('/api/requests', (req, res) => {
    if (!checkRateLimit(`req-create:${req.ip || 'unknown'}`, 30, 15 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many booking requests. Please wait a moment and try again.',
      });
      return;
    }
    const result = vardaanStore.createServiceRequest(req.body || {});
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.status(result.status).json({ ok: true, request: result.data });
  });

  // Atomic exclusive first-to-accept lock by an approved partner or departmental doctor
  app.post('/api/requests/:requestId/accept', (req, res) => {
    const { viaCookie, session } = resolveRequestSession(req);
    if (viaCookie && !isSameOriginRequest(req)) {
      res.status(403).json({ ok: false, error: 'Invalid request origin.' });
      return;
    }
    const role = session ? normalizeAuthRole(session.role) : null;
    if (!session || !role) {
      res.status(401).json({ ok: false, error: 'Verified sign-in required to accept requests.' });
      return;
    }
    const requestId = String(req.params.requestId || '').trim();
    const result = vardaanStore.acceptRequestExclusively(requestId, role, session.phone);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, request: result.data });
  });

  // Update request status/assignment (Admin, owning Customer cancel, or exclusive accepting Partner/Doctor)
  app.patch('/api/requests/:requestId', (req, res) => {
    const { viaCookie, session } = resolveRequestSession(req);
    if (viaCookie && !isSameOriginRequest(req)) {
      res.status(403).json({ ok: false, error: 'Invalid request origin.' });
      return;
    }
    const role = session ? normalizeAuthRole(session.role) : null;
    if (!session || !role) {
      res.status(401).json({ ok: false, error: 'Verified sign-in required to update requests.' });
      return;
    }
    const requestId = String(req.params.requestId || '').trim();
    const result = vardaanStore.updateServiceRequest(
      requestId,
      role,
      session.phone,
      req.body || {}
    );
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, request: result.data });
  });

  // Attach a Lab/Clinical Report, Prescription, or Medicine Bill to a customer's request
  app.post('/api/requests/:requestId/documents', (req, res) => {
    const { viaCookie, session } = resolveRequestSession(req);
    if (viaCookie && !isSameOriginRequest(req)) {
      res.status(403).json({ ok: false, error: 'Invalid request origin.' });
      return;
    }
    if (!checkRateLimit(`req-doc:${req.ip || 'unknown'}`, 40, 15 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many document uploads. Please wait a few minutes.',
      });
      return;
    }
    const role = session ? normalizeAuthRole(session.role) : null;
    if (!session || !role) {
      res.status(401).json({
        ok: false,
        error: 'Verified sign-in required to attach medical records or bills.',
      });
      return;
    }
    const requestId = String(req.params.requestId || '').trim();
    const result = vardaanStore.addRequestDocument(
      requestId,
      role,
      session.phone,
      req.body || {}
    );
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.status(result.status).json({ ok: true, request: result.data });
  });

  // Submit online UPI payment proof or partner COD settlement
  app.post('/api/settlements', (req, res) => {
    const { viaCookie, session } = resolveRequestSession(req);
    if (viaCookie && !isSameOriginRequest(req)) {
      res.status(403).json({ ok: false, error: 'Invalid request origin.' });
      return;
    }
    const role = session ? normalizeAuthRole(session.role) : null;
    const result = vardaanStore.createSettlement(
      req.body || {},
      session && role ? { role, phone: session.phone } : null
    );
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.status(result.status).json({ ok: true, settlement: result.data });
  });

  // Admin-only verify/reject settlement
  app.patch('/api/admin/settlements/:settlementId', (req, res) => {
    const { viaCookie, session } = resolveRequestSession(req);
    if (viaCookie && !isSameOriginRequest(req)) {
      res.status(403).json({ ok: false, error: 'Invalid request origin.' });
      return;
    }
    const role = session ? normalizeAuthRole(session.role) : null;
    if (!session || role !== 'admin') {
      res.status(403).json({ ok: false, error: 'Admin authorization required.' });
      return;
    }
    const settlementId = String(req.params.settlementId || '').trim();
    const result = vardaanStore.updateSettlementByAdmin(
      settlementId,
      req.body?.status,
      req.body?.adminNote,
      req.body?.verifiedByName
    );
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, settlement: result.data });
  });

  // Admin-only delete settlement
  app.delete('/api/admin/settlements/:settlementId', (req, res) => {
    const { viaCookie, session } = resolveRequestSession(req);
    if (viaCookie && !isSameOriginRequest(req)) {
      res.status(403).json({ ok: false, error: 'Invalid request origin.' });
      return;
    }
    const role = session ? normalizeAuthRole(session.role) : null;
    if (!session || role !== 'admin') {
      res.status(403).json({ ok: false, error: 'Admin authorization required.' });
      return;
    }
    const settlementId = String(req.params.settlementId || '').trim();
    const result = vardaanStore.deleteSettlementByAdmin(settlementId);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true });
  });

  // =========================================================================
  // Optional WhatsApp Care & Dispatch Notifications (Not used for login/auth)
  // =========================================================================

  app.get('/api/whatsapp/status', (_req, res) => {
    res.json(readWhatsAppProviderStatus());
  });

  app.post('/api/whatsapp/notify', async (req, res) => {
    const body = req.body as Partial<WhatsAppNotificationEvent> | undefined;
    const eventType = body?.eventType;

    if (
      eventType !== 'booking_created' &&
      eventType !== 'partner_registered' &&
      eventType !== 'partner_status_changed' &&
      eventType !== 'request_status_changed' &&
      eventType !== 'request_broadcast_partner'
    ) {
      res.status(400).json({ ok: false, error: 'Unsupported notification event type.' });
      return;
    }

    const targetPhone = normalizeIndianPhone(body?.toPhone || '');
    if (!targetPhone) {
      res.status(400).json({ ok: false, error: 'Invalid recipient WhatsApp number.' });
      return;
    }

    let sessionProvider: WhatsAppProvider | null = null;
    if (
      eventType === 'partner_status_changed' ||
      eventType === 'request_status_changed' ||
      eventType === 'request_broadcast_partner'
    ) {
      const { viaCookie, session } = resolveRequestSession(req);
      if (viaCookie && !isSameOriginRequest(req)) {
        res.status(403).json({ ok: false, delivered: false, error: 'Invalid request origin.' });
        return;
      }
      if (!session) {
        res.status(401).json({
          ok: false,
          delivered: false,
          error: 'Verified sign-in session required to dispatch notifications.',
        });
        return;
      }
      sessionProvider = session.provider;
    }

    const clientKey = `notify:${req.ip || 'unknown'}:${eventType}`;
    if (!checkRateLimit(clientKey, 20, 10 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        delivered: false,
        error: 'Notification rate limit exceeded. Please try again shortly.',
      });
      return;
    }

    const config =
      resolveWhatsAppProviderConfig(process.env, sessionProvider) ||
      resolveWhatsAppProviderConfig(process.env);
    if (!config) {
      res.json({
        ok: true,
        delivered: false,
        configured: false,
      });
      return;
    }

    const messageText = buildWhatsAppNotificationText(
      body as WhatsAppNotificationEvent
    );

    const recipients = new Set<string>();
    if (eventType === 'booking_created') {
      recipients.add(targetPhone);
      recipients.add(config.adminPhone);
    } else if (eventType === 'partner_registered') {
      recipients.add(config.adminPhone);
    } else if (eventType === 'request_broadcast_partner') {
      const rawList = Array.isArray((body as { toPhones?: unknown[] }).toPhones)
        ? ((body as { toPhones?: unknown[] }).toPhones as unknown[]).slice(0, 25)
        : [targetPhone];
      for (const p of rawList) {
        const clean = normalizeIndianPhone(p);
        if (clean) recipients.add(clean);
      }
      if (recipients.size === 0) recipients.add(targetPhone);
    } else {
      recipients.add(targetPhone);
    }

    const results: { to: string; ok: boolean; error?: string }[] = [];
    for (const recipient of recipients) {
      try {
        const sendRes = await sendWhatsAppTextViaProvider(
          config,
          recipient,
          messageText
        );
        results.push(
          sendRes.ok
            ? { to: recipient, ok: true }
            : { to: recipient, ok: false, error: sendRes.error }
        );
      } catch {
        results.push({ to: recipient, ok: false, error: 'Network error' });
      }
    }

    const deliveredCount = results.filter((r) => r.ok).length;
    res.json({
      ok: deliveredCount > 0,
      delivered: deliveredCount > 0,
      configured: true,
      provider: config.provider,
      deliveredCount,
      totalRecipients: results.length,
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    // Serve a zero-WebSocket /@vite/client shim when HMR/WS is disabled in middlewareMode
    // so Vite 8 never opens an unreachable WebSocket connection behind HTTPS proxies.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(DIST_DIR, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Vardaan Health server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Vardaan Health server:', err);
  process.exit(1);
});
