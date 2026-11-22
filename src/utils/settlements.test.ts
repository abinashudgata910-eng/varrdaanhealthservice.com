import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUpiPaymentLink,
  computePartnerSettlementSummary,
  computeSettlementStats,
  filterSettlements,
  formatInr,
  generateSettlementId,
  sanitizeUtr,
  validateSettlementInput,
  VARDAAN_UPI,
} from './settlements';
import { PaymentSettlementRecord } from '../types/vardaan';

test('VARDAAN_UPI exposes official Union Bank of India UPI details and QR path', () => {
  assert.equal(VARDAAN_UPI.merchantName, 'VARDAAN HEALTH CARE');
  assert.equal(VARDAAN_UPI.bankName, 'Union Bank of India');
  assert.equal(VARDAAN_UPI.upiId, 'vardaanhealthcare@uboi');
  assert.equal(VARDAAN_UPI.qrImagePath, '/assets/aistudio/upi-qr_9d653d47.jpeg');
});

test('buildUpiPaymentLink creates safe UPI deep links with optional amount and sanitized note', () => {
  const base = buildUpiPaymentLink();
  assert.ok(base.startsWith('upi://pay?'));
  assert.ok(base.includes('pa=vardaanhealthcare%40uboi'));
  assert.ok(base.includes('cu=INR'));
  assert.ok(!base.includes('am='));

  const withAmount = buildUpiPaymentLink({
    amountInr: 1450,
    note: 'COD Settlement VH-40218 <script>alert(1)</script>',
  });
  assert.ok(withAmount.includes('am=1450.00'));
  assert.ok(!withAmount.includes('<script>'));

  const invalidAmount = buildUpiPaymentLink({ amountInr: -50 });
  assert.ok(!invalidAmount.includes('am='));
});

test('sanitizeUtr and validateSettlementInput enforce amount bounds and UTR format', () => {
  assert.equal(sanitizeUtr(' 4321-abcd 9876! '), '4321-ABCD9876');

  const bad = validateSettlementInput({
    amountInr: 0,
    utrNumber: '123',
    requestId: 'bad id!',
  });
  assert.ok(bad.amountInr);
  assert.ok(bad.utrNumber);
  assert.ok(bad.requestId);

  const ok = validateSettlementInput({
    amountInr: 890,
    utrNumber: '432910884721',
    requestId: 'VH-40218',
    notes: 'COD collected from Saheed Nagar delivery',
  });
  assert.deepEqual(ok, {});
});

test('generateSettlementId matches Firestore safe ID regex', () => {
  const id = generateSettlementId(1730000000000);
  assert.match(id, /^STL-\d+-\d{4}$/);
  assert.match(id, /^[a-zA-Z0-9_-]+$/);
});

test('computeSettlementStats, computePartnerSettlementSummary, and filterSettlements aggregate accurately', () => {
  const sample: PaymentSettlementRecord[] = [
    {
      settlementId: 'STL-1',
      settlementType: 'customer_online_upi',
      requestId: 'VH-40218',
      submittedByUid: 'cust-1',
      submittedByName: 'Abinash Udgata',
      submittedByPhone: '9861312048',
      submittedByRole: 'customer',
      amountInr: 650,
      utrNumber: '432900112233',
      upiIdPaidTo: VARDAAN_UPI.upiId,
      notes: 'Medicine bill paid online',
      status: 'verified',
      createdAtMs: 1000,
      updatedAtMs: 1500,
    },
    {
      settlementId: 'STL-2',
      settlementType: 'partner_cod_settlement',
      requestId: 'VH-40219',
      submittedByUid: 'hp-sunita-01',
      submittedByName: 'Sunita Mohanty, RN',
      submittedByPhone: '9861445012',
      submittedByRole: 'health_partner',
      amountInr: 2500,
      utrNumber: '432900445566',
      upiIdPaidTo: VARDAAN_UPI.upiId,
      notes: 'Home ICU COD settlement',
      status: 'pending_verification',
      createdAtMs: 2000,
      updatedAtMs: 2000,
    },
    {
      settlementId: 'STL-3',
      settlementType: 'partner_cod_settlement',
      requestId: 'VH-40218',
      submittedByUid: 'dp-rakesh-01',
      submittedByName: 'Rakesh Sahoo',
      submittedByPhone: '9040119822',
      submittedByRole: 'delivery_partner',
      amountInr: 1200,
      utrNumber: '432900778899',
      upiIdPaidTo: VARDAAN_UPI.upiId,
      notes: 'Evening medicine COD settled',
      status: 'verified',
      createdAtMs: 3000,
      updatedAtMs: 3500,
    },
    {
      settlementId: 'STL-4',
      settlementType: 'partner_cod_settlement',
      requestId: 'COD-BATCH',
      submittedByUid: 'dp-rakesh-01',
      submittedByName: 'Rakesh Sahoo',
      submittedByPhone: '9040119822',
      submittedByRole: 'delivery_partner',
      amountInr: 400,
      utrNumber: '432900999999',
      upiIdPaidTo: VARDAAN_UPI.upiId,
      notes: 'Duplicate UTR',
      status: 'rejected',
      adminNote: 'UTR not found in bank statement',
      createdAtMs: 4000,
      updatedAtMs: 4200,
    },
  ];

  const stats = computeSettlementStats(sample);
  assert.equal(stats.totalCount, 4);
  assert.equal(stats.pendingCount, 1);
  assert.equal(stats.pendingAmountInr, 2500);
  assert.equal(stats.verifiedCount, 2);
  assert.equal(stats.verifiedAmountInr, 1850);
  assert.equal(stats.customerUpiVerifiedInr, 650);
  assert.equal(stats.partnerCodVerifiedInr, 1200);
  assert.equal(stats.partnerCodPendingInr, 2500);
  assert.equal(stats.deliveryPartnerSettledInr, 1200);
  assert.equal(stats.rejectedCount, 1);

  const rakeshSummary = computePartnerSettlementSummary('dp-rakesh-01', '9040119822', sample);
  assert.equal(rakeshSummary.submittedCount, 2);
  assert.equal(rakeshSummary.verifiedAmountInr, 1200);
  assert.equal(rakeshSummary.rejectedCount, 1);

  const filtered = filterSettlements(sample, {
    type: 'partner_cod_settlement',
    status: 'pending_verification',
    search: 'sunita',
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].settlementId, 'STL-2');

  assert.equal(formatInr(2500), '₹2,500');
});
