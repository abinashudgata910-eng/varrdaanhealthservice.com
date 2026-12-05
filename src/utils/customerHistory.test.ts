import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  PaymentSettlementRecord,
  ServiceRequestRecord,
} from '../types/vardaan.ts';
import {
  buildCustomerHistoryItems,
  buildDownloadableRecordText,
  filterCustomerHistoryItems,
  summarizeCustomerHistory,
  validateNewDocumentInput,
} from './customerHistory.ts';

const sampleRequests: ServiceRequestRecord[] = [
  {
    requestId: 'VH-9001',
    customerId: 'cust-9437009001',
    customerName: 'Ritu Mishra',
    customerPhone: '9437009001',
    serviceType: 'medicine_delivery',
    address: 'Plot 12, Saheed Nagar',
    pincode: '751007',
    notes: 'Urgent BP tablets',
    paymentMethod: 'online_upi',
    prescriptionPhotoDataUrl:
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    documents: [
      {
        documentId: 'DOC-1',
        requestId: 'VH-9001',
        category: 'medicine_bill',
        title: 'Pharmacy Invoice — Telma 40mg',
        notes: 'Telma 40mg x2 strips',
        amountInr: 420,
        billNumber: 'INV-9001',
        uploadedByUid: 'dp-1',
        uploadedByName: 'Rakesh Sahoo',
        uploadedByRole: 'delivery_partner',
        createdAtMs: 1_750_000_200_000,
      },
      {
        documentId: 'DOC-2',
        requestId: 'VH-9001',
        category: 'prescription',
        title: 'Cardiology Prescription',
        notes: 'Take 1 tab morning',
        uploadedByUid: 'doc-1',
        uploadedByName: 'Dr. Ananya',
        uploadedByRole: 'doctor',
        createdAtMs: 1_750_000_150_000,
      },
    ],
    status: 'completed',
    assignedPartnerId: 'dp-1',
    assignedPartnerName: 'Rakesh Sahoo',
    assignedPartnerRole: 'delivery_partner',
    assignedDoctorId: '',
    assignedDoctorName: '',
    slaMinutes: 60,
    createdAtMs: 1_750_000_100_000,
    updatedAtMs: 1_750_000_200_000,
  },
  {
    requestId: 'VH-9002',
    customerId: 'cust-9437009001',
    customerName: 'Ritu Mishra',
    customerPhone: '9437009001',
    serviceType: 'sample_collection',
    address: 'Plot 12, Saheed Nagar',
    pincode: '751007',
    notes: 'Fasting HbA1c',
    documents: [
      {
        documentId: 'DOC-3',
        requestId: 'VH-9002',
        category: 'report',
        title: 'HbA1c & CBC Blood Report',
        notes: 'HbA1c 6.2%, normal CBC',
        uploadedByUid: 'hp-1',
        uploadedByName: 'Sunita Mohanty, RN',
        uploadedByRole: 'health_partner',
        createdAtMs: 1_750_000_300_000,
      },
    ],
    status: 'completed',
    assignedPartnerId: 'hp-1',
    assignedPartnerName: 'Sunita Mohanty, RN',
    assignedPartnerRole: 'health_partner',
    assignedDoctorId: '',
    assignedDoctorName: '',
    slaMinutes: 60,
    createdAtMs: 1_750_000_250_000,
    updatedAtMs: 1_750_000_300_000,
  },
];

const sampleSettlements: PaymentSettlementRecord[] = [
  {
    settlementId: 'STL-9001',
    settlementType: 'customer_online_upi',
    requestId: 'VH-9001',
    submittedByUid: 'cust-9437009001',
    submittedByName: 'Ritu Mishra',
    submittedByPhone: '9437009001',
    submittedByRole: 'customer',
    amountInr: 420,
    utrNumber: '432998811223',
    upiIdPaidTo: 'q023309929@ybl',
    notes: 'Paid via PhonePe UPI',
    status: 'verified',
    verifiedByName: 'Vardaan Admin Desk',
    createdAtMs: 1_750_000_400_000,
    updatedAtMs: 1_750_000_400_000,
  },
  {
    // Partner COD settlement must NOT leak into customer's history list
    settlementId: 'STL-COD-1',
    settlementType: 'partner_cod_settlement',
    requestId: 'VH-9001',
    submittedByUid: 'dp-1',
    submittedByName: 'Rakesh Sahoo',
    submittedByPhone: '9040119822',
    submittedByRole: 'delivery_partner',
    amountInr: 420,
    utrNumber: '998877665544',
    upiIdPaidTo: 'q023309929@ybl',
    notes: 'COD deposit',
    status: 'verified',
    createdAtMs: 1_750_000_500_000,
    updatedAtMs: 1_750_000_500_000,
  },
];

test('buildCustomerHistoryItems aggregates reports, prescriptions (doctor + booking), and medicine bills/UPI receipts newest-first', () => {
  const items = buildCustomerHistoryItems(sampleRequests, sampleSettlements);
  assert.equal(items.length, 5);
  assert.equal(items[0].id, 'upi-bill-STL-9001');
  assert.equal(items[1].id, 'DOC-3');

  const summary = summarizeCustomerHistory(items);
  assert.equal(summary.totalDocuments, 5);
  assert.equal(summary.reportsCount, 1);
  assert.equal(summary.prescriptionsCount, 2); // 1 clinician Rx + 1 booking-time uploaded Rx
  assert.equal(summary.medicineBillsCount, 2); // 1 pharmacy invoice + 1 customer UPI receipt
  assert.equal(summary.totalBilledInr, 840);
});

test('filterCustomerHistoryItems filters accurately by category and search query', () => {
  const items = buildCustomerHistoryItems(sampleRequests, sampleSettlements);
  assert.equal(filterCustomerHistoryItems(items, 'report').length, 1);
  assert.equal(filterCustomerHistoryItems(items, 'prescription').length, 2);
  assert.equal(filterCustomerHistoryItems(items, 'medicine_bill').length, 2);
  assert.equal(filterCustomerHistoryItems(items, 'all', 'HbA1c').length, 1);
  assert.equal(filterCustomerHistoryItems(items, 'medicine_bill', 'INV-9001').length, 1);
});

test('validateNewDocumentInput enforces required fields and positive amount for medicine bills', () => {
  const missingAmount = validateNewDocumentInput({
    category: 'medicine_bill',
    title: 'Pharmacy Bill',
  });
  assert.equal(missingAmount.ok, false);

  const shortTitle = validateNewDocumentInput({
    category: 'report',
    title: 'Ab',
  });
  assert.equal(shortTitle.ok, false);

  const validBill = validateNewDocumentInput({
    category: 'medicine_bill',
    title: 'Pharmacy Tax Invoice',
    amountInr: '640.50',
    billNumber: 'vh-inv-77',
    notes: 'Amoxicillin + Paracetamol',
  });
  assert.equal(validBill.ok, true);
  if (validBill.ok) {
    assert.equal(validBill.normalized.amountInr, 640.5);
    assert.equal(validBill.normalized.billNumber, 'VH-INV-77');
  }
});

test('buildDownloadableRecordText produces clean plain-text summary with patient and bill metadata', () => {
  const items = buildCustomerHistoryItems(sampleRequests, sampleSettlements);
  const bill = items.find((i) => i.id === 'DOC-1')!;
  const txt = buildDownloadableRecordText(bill, 'Ritu Mishra', '9437009001');
  assert.ok(txt.includes('VARDAAN HEALTH'));
  assert.ok(txt.includes('Pharmacy Invoice — Telma 40mg'));
  assert.ok(txt.includes('INV-9001'));
  assert.ok(txt.includes('9437009001'));
});
