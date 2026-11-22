import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createPasswordAuthManager,
  normalizeAuthRole,
} from './src/server/passwordAuthService.ts';
import {
  buildWhatsAppNotificationText,
  createWhatsAppOtpManager,
  normalizeIndianPhone,
  readWhatsAppProviderStatus,
  resolveWhatsAppProviderConfig,
  sendWhatsAppTextViaProvider,
  type WhatsAppNotificationEvent,
  type WhatsAppProvider,
} from './src/server/whatsappService.ts';
import {
  extractIndianPincodeFromAddressComponents,
  isValidCoordinatePair,
} from './src/utils/mapsHelpers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const CANONICAL_SITE_URL = 'https://vardaanhealthservice.com';

const sessionSigner = createWhatsAppOtpManager();
const passwordAuth = createPasswordAuthManager();
const rateBuckets = new Map<string, number[]>();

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
  app.use(express.json({ limit: '64kb' }));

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

    res.json({
      ok: true,
      phone: result.phone,
      role: 'admin',
      authMethod: 'password',
      verifiedAtMs: nowMs,
      sessionToken,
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

    res.json({
      ok: true,
      phone: result.phone,
      role: result.role,
      authMethod: 'password',
      verifiedAtMs: nowMs,
      sessionToken,
    });
  });

  // Authenticated password rotation (requires valid Bearer session token)
  app.post('/api/auth/change-password', async (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    const session = sessionSigner.verifySessionToken(token);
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
      eventType !== 'request_status_changed'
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
      eventType === 'request_status_changed'
    ) {
      const token = extractBearerToken(req.headers.authorization);
      const session = sessionSigner.verifySessionToken(token);
      if (!session) {
        res.status(401).json({
          ok: false,
          delivered: false,
          error: 'Verified sign-in session required to dispatch status notifications.',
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
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Vardaan Health server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
