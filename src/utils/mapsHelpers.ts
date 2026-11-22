export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface SelectedMapLocation {
  lat: number;
  lng: number;
  formattedAddress: string;
  pincode: string;
  placeName?: string;
}

/** Initial viewport center for Vardaan Health 1-hour home care coverage (Bhubaneswar, Odisha, India) */
export const DEFAULT_MAP_CENTER: LatLngPoint = {
  lat: 20.2961,
  lng: 85.8245,
};

export interface GenericAddressComponent {
  types?: string[];
  longText?: string | null;
  shortText?: string | null;
  long_name?: string | null;
  short_name?: string | null;
}

export function isValidCoordinatePair(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Extracts a 6-digit Indian PIN code from Google Places (New) addressComponents,
 * Geocoding REST address_components, or formattedAddress text.
 */
export function extractIndianPincodeFromAddressComponents(
  components?: GenericAddressComponent[] | null,
  formattedAddress?: string
): string {
  if (Array.isArray(components)) {
    for (const comp of components) {
      if (Array.isArray(comp.types) && comp.types.includes('postal_code')) {
        const candidate = String(
          comp.longText || comp.shortText || comp.long_name || comp.short_name || ''
        )
          .replace(/\D/g, '')
          .trim();
        if (/^[1-9]\d{5}$/.test(candidate)) {
          return candidate;
        }
      }
    }
  }

  if (formattedAddress) {
    const match = formattedAddress.match(/\b([1-9]\d{5})\b/);
    if (match?.[1]) {
      return match[1];
    }
  }

  return '';
}

export function buildGoogleMapsPinUrl(lat: number, lng: number): string {
  if (!isValidCoordinatePair(lat, lng)) {
    return 'https://www.google.com/maps';
  }
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function isQuotaErrorLike(err: unknown, httpStatus?: number): boolean {
  if (httpStatus === 429) return true;
  if (!err) return false;
  const text =
    typeof err === 'string'
      ? err
      : err instanceof Error
        ? `${err.name} ${err.message}`
        : JSON.stringify(err);
  return (
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OverQuotaMapError') ||
    text.includes('QuotaExceededError')
  );
}

export function dispatchMapsQuotaExceeded(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}
