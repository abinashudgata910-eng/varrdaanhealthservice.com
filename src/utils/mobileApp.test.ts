import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectMobilePlatform,
  isValidReverseDomainAppId,
  MOBILE_STORE_CONFIG,
  validateStoreManifestShape,
} from './mobileApp';

test('detectMobilePlatform classifies iOS, Android, desktop, and standalone accurately', () => {
  const ios = detectMobilePlatform(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15',
    false
  );
  assert.equal(ios.platform, 'ios');
  assert.equal(ios.isStandalone, false);

  const androidInstalled = detectMobilePlatform(
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36',
    true
  );
  assert.equal(androidInstalled.platform, 'android');
  assert.equal(androidInstalled.isStandalone, true);

  const nativeCapacitor = detectMobilePlatform(
    'Mozilla/5.0 (Linux; Android 14; Pixel 8)',
    false,
    true
  );
  assert.equal(nativeCapacitor.isNativeCapacitor, true);
  assert.equal(nativeCapacitor.isStandalone, true);

  const desktop = detectMobilePlatform(
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/125.0.0.0',
    false
  );
  assert.equal(desktop.platform, 'desktop');
});

test('MOBILE_STORE_CONFIG has valid reverse-domain Play Store / App Store bundle ID and <= 12 char shortName', () => {
  assert.equal(isValidReverseDomainAppId(MOBILE_STORE_CONFIG.appId), true);
  assert.equal(isValidReverseDomainAppId('bad_id'), false);
  assert.ok(MOBILE_STORE_CONFIG.shortName.length <= 12);
});

test('validateStoreManifestShape accepts compliant manifest and rejects non-compliant configs', () => {
  const valid = validateStoreManifestShape({
    id: '/',
    name: MOBILE_STORE_CONFIG.appName,
    short_name: MOBILE_STORE_CONFIG.shortName,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    icons: [
      { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, []);

  const invalid = validateStoreManifestShape({
    name: 'Vardaan Health',
    short_name: 'Vardaan Health Care App',
    start_url: '/home',
    display: 'browser',
    icons: [
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable',
      },
    ],
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.length >= 4);
});
