export type MobilePlatform = 'ios' | 'android' | 'desktop';

export interface MobilePlatformInfo {
  platform: MobilePlatform;
  isStandalone: boolean;
  isNativeCapacitor: boolean;
}

export const MOBILE_STORE_CONFIG = {
  appId: 'com.vardaanhealthservice.app',
  appName: 'Vardaan Health',
  shortName: 'Vardaan',
  version: '1.0.0',
  buildNumber: 1,
  themeColor: '#0F766E',
  backgroundColor: '#FFFFFF',
  privacyContactEmail: 'vardaanhealthcare4@gmail.com',
  helplinePhone: '+91 98613 12048',
  websiteUrl: 'https://vardaanhealthservice.com',
} as const;

export function detectMobilePlatform(
  userAgent: string,
  isStandalone: boolean,
  isNativeCapacitor = false
): MobilePlatformInfo {
  const ua = (userAgent || '').toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isAndroid = /android/.test(ua);

  const platform: MobilePlatform = isIOS
    ? 'ios'
    : isAndroid
      ? 'android'
      : 'desktop';

  return {
    platform,
    isStandalone: Boolean(isStandalone || isNativeCapacitor),
    isNativeCapacitor: Boolean(isNativeCapacitor),
  };
}

export interface ManifestIconSpec {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

export interface StoreManifestInput {
  id?: string;
  name?: string;
  short_name?: string;
  start_url?: string;
  scope?: string;
  display?: string;
  icons?: ManifestIconSpec[];
}

export function validateStoreManifestShape(
  manifest: StoreManifestInput
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!manifest.id) errors.push('Missing manifest id');
  if (!manifest.name) errors.push('Missing manifest name');
  if (!manifest.short_name) {
    errors.push('Missing manifest short_name');
  } else if (manifest.short_name.length > 12) {
    errors.push('manifest short_name must be <= 12 characters');
  }
  if (manifest.start_url !== '/') errors.push('start_url should be "/"');
  if (manifest.scope !== '/') errors.push('scope should be "/"');
  if (manifest.display !== 'standalone') {
    errors.push('display should be "standalone"');
  }

  const icons = manifest.icons || [];
  const has192Any = icons.some(
    (i) => i.sizes === '192x192' && i.type === 'image/png' && i.purpose === 'any'
  );
  const has512Any = icons.some(
    (i) => i.sizes === '512x512' && i.type === 'image/png' && i.purpose === 'any'
  );
  const has512Maskable = icons.some(
    (i) =>
      i.sizes === '512x512' &&
      i.type === 'image/png' &&
      i.purpose === 'maskable'
  );
  const hasMixedPurpose = icons.some(
    (i) => i.purpose && i.purpose.includes('any') && i.purpose.includes('maskable')
  );

  if (!has192Any) errors.push('Missing 192x192 PNG any icon');
  if (!has512Any) errors.push('Missing 512x512 PNG any icon');
  if (!has512Maskable) errors.push('Missing 512x512 PNG maskable icon');
  if (hasMixedPurpose) {
    errors.push('Icon purpose must separate "any" and "maskable"');
  }

  return { valid: errors.length === 0, errors };
}

export function isValidReverseDomainAppId(appId: string): boolean {
  return /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){2,}$/.test(appId.trim());
}
