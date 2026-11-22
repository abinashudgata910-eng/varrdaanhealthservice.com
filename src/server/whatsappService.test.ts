import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildTwilioWhatsAppFormParams,
  buildWhatsAppNotificationText,
  buildWhatsAppOtpMessageText,
  buildWhatsAppOtpPayload,
  createWhatsAppOtpManager,
  normalizeIndianPhone,
  normalizeTwilioWhatsAppFrom,
  readTwilioWhatsAppConfig,
  readWhatsAppConfig,
  readWhatsAppProviderStatus,
  resolveWhatsAppProviderConfig,
} from './whatsappService.ts';

test('normalizeIndianPhone accepts valid 10-digit and +91 Indian numbers and rejects invalid ones', () => {
  assert.equal(normalizeIndianPhone('9861312048'), '9861312048');
  assert.equal(normalizeIndianPhone('+91 98613 12048'), '9861312048');
  assert.equal(normalizeIndianPhone('09861312048'), '9861312048');
  assert.equal(normalizeIndianPhone('1234567890'), null);
  assert.equal(normalizeIndianPhone('98613'), null);
});

test('WhatsApp OTP manager enforces cooldown, constant-time verification, expiry, provider metadata, and Bearer tokens', () => {
  const mgr = createWhatsAppOtpManager('test-secret-key-only-for-unit-tests');
  const t0 = 1_700_000_000_000;

  const issued = mgr.issueOtp('9861312048', t0, 'twilio');
  assert.equal(issued.ok, true);
  if (!issued.ok) return;
  assert.match(issued.otpCode, /^[0-9]{6}$/);
  assert.equal(issued.provider, 'twilio');

  // Cooldown blocks immediate resend
  const tooSoon = mgr.issueOtp('9861312048', t0 + 5_000, 'twilio');
  assert.equal(tooSoon.ok, false);

  // Wrong code fails
  const wrong = mgr.verifyOtp('9861312048', '000000', t0 + 10_000);
  assert.equal(wrong.ok, false);

  // Correct code succeeds and returns verifiable Bearer token with provider metadata
  const verified = mgr.verifyOtp('9861312048', issued.otpCode, t0 + 15_000);
  assert.equal(verified.ok, true);
  if (!verified.ok) return;
  assert.equal(verified.provider, 'twilio');
  assert.equal(verified.verifiedAtMs, t0 + 15_000);

  const session = mgr.verifySessionToken(verified.sessionToken, t0 + 20_000);
  assert.deepEqual(session, {
    phone: '9861312048',
    provider: 'twilio',
    authMethod: 'whatsapp_otp',
  });

  // OTP cannot be replayed after success
  const replay = mgr.verifyOtp('9861312048', issued.otpCode, t0 + 25_000);
  assert.equal(replay.ok, false);

  // Expired OTP is rejected
  const issued2 = mgr.issueOtp('9437122048', t0, 'meta');
  assert.equal(issued2.ok, true);
  if (!issued2.ok) return;
  const expired = mgr.verifyOtp('9437122048', issued2.otpCode, t0 + 6 * 60 * 1000);
  assert.equal(expired.ok, false);
});

test('Meta & Twilio WhatsApp payload builders and notification templates format recipients safely', () => {
  const otpPayload = buildWhatsAppOtpPayload('9861312048', '482910', 'vardaan_otp');
  assert.equal(otpPayload.to, '919861312048');
  assert.equal(otpPayload.template.name, 'vardaan_otp');

  const twilioParams = buildTwilioWhatsAppFormParams(
    'whatsapp:+14155238886',
    '9861312048',
    buildWhatsAppOtpMessageText('482910')
  );
  assert.equal(twilioParams.get('From'), 'whatsapp:+14155238886');
  assert.equal(twilioParams.get('To'), 'whatsapp:+919861312048');
  assert.match(twilioParams.get('Body') || '', /482910/);

  const bookingText = buildWhatsAppNotificationText({
    eventType: 'booking_created',
    toPhone: '9861312048',
    requestId: 'VH-50123',
    customerName: 'Abinash Udgata',
    serviceLabel: 'Home ICU Setup',
    address: 'Plot 142, Saheed Nagar',
    pincode: '751007',
  });
  assert.match(bookingText, /VH-50123/);
  assert.match(bookingText, /Home ICU Setup/);
  assert.match(bookingText, /98613 12048/);

  const termText = buildWhatsAppNotificationText({
    eventType: 'partner_status_changed',
    toPhone: '9040119822',
    partnerName: 'Rakesh Sahoo',
    roleLabel: 'Delivery Partner',
    approvalStatus: 'terminated',
    reason: 'Expired driving license',
  });
  assert.match(termText, /TERMINATED/);
  assert.match(termText, /Expired driving license/);
});

test('Meta and Twilio config parsers reject placeholders/invalid SIDs and resolve active provider', () => {
  assert.equal(
    readWhatsAppConfig({
      WHATSAPP_PHONE_NUMBER_ID: 'YOUR_META_WHATSAPP_PHONE_NUMBER_ID',
      WHATSAPP_ACCESS_TOKEN: 'YOUR_META_WHATSAPP_CLOUD_API_ACCESS_TOKEN',
    }),
    null
  );
  assert.equal(
    readTwilioWhatsAppConfig({
      TWILIO_ACCOUNT_SID: 'INVALID_SID',
      TWILIO_AUTH_TOKEN: 'token123',
      TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886',
    }),
    null
  );
  assert.equal(
    normalizeTwilioWhatsAppFrom('+1 415 523 8886'),
    'whatsapp:+14155238886'
  );

  const validTwilioSid = 'AC' + '1'.repeat(32);
  const bothEnv = {
    WHATSAPP_PROVIDER: 'twilio',
    WHATSAPP_PHONE_NUMBER_ID: '123456789012345',
    WHATSAPP_ACCESS_TOKEN: 'EAAGm0PX4ZCpsValid',
    TWILIO_ACCOUNT_SID: validTwilioSid,
    TWILIO_AUTH_TOKEN: 'twilio-secret-token',
    TWILIO_WHATSAPP_FROM: '+14155238886',
  };

  const status = readWhatsAppProviderStatus(bothEnv);
  assert.equal(status.configured, true);
  assert.equal(status.activeProvider, 'twilio');
  assert.deepEqual(status.providers, { meta: true, twilio: true });

  const metaOverride = resolveWhatsAppProviderConfig(bothEnv, 'meta');
  assert.equal(metaOverride?.provider, 'meta');

  const twilioOverride = resolveWhatsAppProviderConfig(bothEnv, 'twilio');
  assert.equal(twilioOverride?.provider, 'twilio');
});
