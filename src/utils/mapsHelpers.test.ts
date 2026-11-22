import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildGoogleMapsPinUrl,
  extractIndianPincodeFromAddressComponents,
  isQuotaErrorLike,
  isValidCoordinatePair,
} from './mapsHelpers.ts';

test('extractIndianPincodeFromAddressComponents parses Places (New) postal_code', () => {
  const pin = extractIndianPincodeFromAddressComponents(
    [
      { types: ['locality'], longText: 'Bhubaneswar' },
      { types: ['postal_code'], longText: '751007', shortText: '751007' },
    ],
    'Saheed Nagar, Bhubaneswar, Odisha'
  );
  assert.equal(pin, '751007');
});

test('extractIndianPincodeFromAddressComponents parses Geocoding REST long_name and falls back to address text', () => {
  const fromRest = extractIndianPincodeFromAddressComponents([
    { types: ['postal_code'], long_name: '751015' },
  ]);
  assert.equal(fromRest, '751015');

  const fromText = extractIndianPincodeFromAddressComponents(
    [],
    'Plot 42, Nayapalli, Bhubaneswar, Odisha 751012, India'
  );
  assert.equal(fromText, '751012');

  const invalidZeroStart = extractIndianPincodeFromAddressComponents(
    [{ types: ['postal_code'], longText: '001234' }],
    'No valid pin here'
  );
  assert.equal(invalidZeroStart, '');
});

test('isValidCoordinatePair and buildGoogleMapsPinUrl validate bounds safely', () => {
  assert.equal(isValidCoordinatePair(20.2961, 85.8245), true);
  assert.equal(isValidCoordinatePair(95, 85.8245), false);
  assert.equal(isValidCoordinatePair(Number.NaN, 85.8245), false);
  assert.equal(
    buildGoogleMapsPinUrl(20.2961, 85.8245),
    'https://www.google.com/maps/search/?api=1&query=20.296100,85.824500'
  );
});

test('isQuotaErrorLike flags quota exhaustion without false positives on normal misses', () => {
  assert.equal(isQuotaErrorLike(null, 429), true);
  assert.equal(isQuotaErrorLike(new Error('RESOURCE_EXHAUSTED: quota')), true);
  assert.equal(isQuotaErrorLike('OVER_QUERY_LIMIT'), true);
  assert.equal(isQuotaErrorLike('ZERO_RESULTS', 200), false);
  assert.equal(isQuotaErrorLike(new Error('NOT_FOUND'), 404), false);
});
