import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVardaanWhatsAppUrl,
  canPartnerAccessJobs,
  computeSlaRemaining,
  generateSixDigitOtp,
  initialApprovalStatusForRole,
  isValidIndianMobile,
  normalizeIndianMobile,
  validateRegistrationPayload,
  validateServiceBooking,
  VARDAAN_BRAND,
  verifyOtpCode,
} from './vardaan';

test('mobile normalization and OTP generation/verification enforce 10-digit Indian numbers', () => {
  assert.equal(normalizeIndianMobile('+91 98613 12048'), '9861312048');
  assert.equal(isValidIndianMobile('9861312048'), true);
  assert.equal(isValidIndianMobile('1234567890'), false);

  const otp = generateSixDigitOtp();
  assert.match(otp, /^\d{6}$/);
  assert.equal(verifyOtpCode(otp, otp), true);
  assert.equal(verifyOtpCode(otp, '000000'), false);
});

test('partner registration requires registration number + certificate photo for doctor/health partner and driving license for delivery partner', () => {
  const doctorInvalid = validateRegistrationPayload({
    role: 'doctor',
    fullName: 'Dr. Anjali Mohanty',
    phone: '9861312048',
    email: 'dr@vardaanhealthservice.com',
    registrationNumber: '',
    drivingLicenseNumber: '',
    specialization: 'Critical Care',
    documentPhotoName: '',
    documentPhotoDataUrl: '',
  });
  assert.ok(doctorInvalid.registrationNumber);
  assert.ok(doctorInvalid.documentPhoto);

  const deliveryInvalid = validateRegistrationPayload({
    role: 'delivery_partner',
    fullName: 'Rakesh Sahoo',
    phone: '9861312048',
    email: '',
    registrationNumber: '',
    drivingLicenseNumber: '12',
    specialization: '',
    documentPhotoName: '',
    documentPhotoDataUrl: '',
  });
  assert.ok(deliveryInvalid.drivingLicenseNumber);
  assert.ok(deliveryInvalid.documentPhoto);

  const healthPartnerValid = validateRegistrationPayload({
    role: 'health_partner',
    fullName: 'Sunita Das',
    phone: '9437011223',
    email: 'sunita@vardaan.in',
    registrationNumber: 'INC-OD-77821',
    drivingLicenseNumber: '',
    specialization: 'ICU Nursing',
    documentPhotoName: 'nursing-cert.jpg',
    documentPhotoDataUrl: 'data:image/jpeg;base64,abc',
  });
  assert.equal(Object.keys(healthPartnerValid).length, 0);
});

test('partner initial status is pending and admin termination immediately revokes access', () => {
  assert.equal(initialApprovalStatusForRole('customer'), 'approved');
  assert.equal(initialApprovalStatusForRole('doctor'), 'pending');
  assert.equal(initialApprovalStatusForRole('health_partner'), 'pending');
  assert.equal(initialApprovalStatusForRole('delivery_partner'), 'pending');

  assert.equal(canPartnerAccessJobs({ role: 'doctor', approvalStatus: 'pending' }), false);
  assert.equal(canPartnerAccessJobs({ role: 'doctor', approvalStatus: 'approved' }), true);
  assert.equal(canPartnerAccessJobs({ role: 'doctor', approvalStatus: 'terminated' }), false);
  assert.equal(canPartnerAccessJobs({ role: 'delivery_partner', approvalStatus: 'terminated' }), false);
});

test('1-hour SLA countdown tracks on_track, urgent (<=15m), breached, and completed states', () => {
  const start = 1_000_000_000;
  const at10m = computeSlaRemaining(start, start + 10 * 60 * 1000, 'requested', 60);
  assert.equal(at10m.state, 'on_track');
  assert.equal(at10m.formattedCountdown, '50:00 left');

  const at50m = computeSlaRemaining(start, start + 50 * 60 * 1000, 'en_route', 60);
  assert.equal(at50m.state, 'urgent');
  assert.equal(at50m.formattedCountdown, '10:00 left');

  const at65m = computeSlaRemaining(start, start + 65 * 60 * 1000, 'assigned', 60);
  assert.equal(at65m.state, 'breached');
  assert.equal(at65m.formattedCountdown, '+5m over 1hr SLA');

  const done = computeSlaRemaining(start, start + 30 * 60 * 1000, 'completed', 60);
  assert.equal(done.state, 'completed');
  assert.equal(done.formattedCountdown, 'Fulfilled');
});

test('booking validation and Vardaan Health WhatsApp dispatch link use official 9861312048 contact', () => {
  const badBooking = validateServiceBooking({
    serviceType: 'home_icu',
    customerName: 'A',
    customerPhone: '1234',
    address: 'short',
    pincode: '000000',
    notes: '',
  });
  assert.ok(badBooking.customerName);
  assert.ok(badBooking.customerPhone);
  assert.ok(badBooking.address);
  assert.ok(badBooking.pincode);

  assert.equal(VARDAAN_BRAND.phoneRaw, '9861312048');
  assert.equal(VARDAAN_BRAND.email, 'vardaanhealthcare4@gmail.com');
  assert.equal(VARDAAN_BRAND.website, 'vardaanhealthservice.com');

  const waUrl = buildVardaanWhatsAppUrl('Need Home ICU within 1 hour');
  assert.ok(waUrl.startsWith('https://wa.me/919861312048?text='));
});
