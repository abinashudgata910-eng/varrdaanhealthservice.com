import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createVardaanStore } from './vardaanStore.ts';

test('health partner, delivery partner, and doctor registrations force pending approval and immediately appear to Admin across restarts', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vardaan-store-'));
  const storePath = path.join(tmpDir, 'vardaan-store.json');

  try {
    const store1 = createVardaanStore({ storePath });

    // Even if a malicious client attempts to pass approvalStatus: 'approved', server forces 'pending'
    const healthRes = store1.upsertAuthenticatedUserProfile('health_partner', '9437110001', {
      fullName: 'Nurse Priya Dash',
      registrationNumber: 'INC-OD-77881',
      specialization: 'Home IV & ICU Nurse',
      documentPhotoName: 'nursing-cert.png',
      documentPhotoDataUrl:
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      approvalStatus: 'approved',
    });
    assert.equal(healthRes.ok, true);
    assert.equal(healthRes.data?.approvalStatus, 'pending');

    const deliveryRes = store1.upsertAuthenticatedUserProfile('delivery_partner', '9437110002', {
      fullName: 'Bikash Swain',
      drivingLicenseNumber: 'OD02-20230099112',
      documentPhotoName: 'dl-front.png',
      approvalStatus: 'approved',
    });
    assert.equal(deliveryRes.ok, true);
    assert.equal(deliveryRes.data?.approvalStatus, 'pending');

    const doctorRes = store1.upsertAuthenticatedUserProfile('doctor', '9437110003', {
      fullName: 'Dr. Swati Mishra',
      registrationNumber: 'NMC-OD-55412',
      department: 'gynecology',
      specialization: 'MS Obstetrics & Gynecology',
      documentPhotoName: 'nmc-cert.png',
      approvalStatus: 'approved',
    });
    assert.equal(doctorRes.ok, true);
    assert.equal(doctorRes.data?.approvalStatus, 'pending');
    assert.equal(doctorRes.data?.department, 'gynecology');

    // Simulate a fresh server instance / separate Admin device loading persisted data
    const store2 = createVardaanStore({ storePath });

    // Unauthenticated callers must get ZERO PII
    const anonState = store2.getScopedStateForSession(null);
    assert.equal(anonState.users.length, 0);
    assert.equal(anonState.requests.length, 0);
    assert.equal(anonState.settlements.length, 0);
    assert.ok(anonState.publicSummary.approvedByRole.doctor >= 1);

    // Admin sees ALL 3 newly registered pending approval requests sorted to the top
    const adminState = store2.getScopedStateForSession({
      role: 'admin',
      phone: '9861312048',
    });
    const pendingNames = adminState.users
      .filter((u) => u.approvalStatus === 'pending')
      .map((u) => u.fullName);
    assert.ok(pendingNames.includes('Nurse Priya Dash'));
    assert.ok(pendingNames.includes('Bikash Swain'));
    assert.ok(pendingNames.includes('Dr. Swati Mishra'));

    // Non-admin partner ONLY sees their own profile (no PII leak of other partners/doctors)
    const healthPartnerState = store2.getScopedStateForSession({
      role: 'health_partner',
      phone: '9437110001',
    });
    assert.equal(healthPartnerState.users.length, 1);
    assert.equal(healthPartnerState.users[0].fullName, 'Nurse Priya Dash');
    assert.equal(healthPartnerState.users[0].approvalStatus, 'pending');

    // Admin approves Nurse Priya Dash -> partner immediately sees approved status
    const approveRes = store2.updatePartnerStatusByAdmin(healthRes.data!.uid, 'approved');
    assert.equal(approveRes.ok, true);
    assert.equal(approveRes.data?.approvalStatus, 'approved');

    const refreshedHealthState = store2.getScopedStateForSession({
      role: 'health_partner',
      phone: '9437110001',
    });
    assert.equal(refreshedHealthState.users[0].approvalStatus, 'approved');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('server enforces atomic first-to-accept exclusive locking and hides accepted requests from other partners', () => {
  const store = createVardaanStore();

  const docA = store.upsertAuthenticatedUserProfile('doctor', '9437220001', {
    fullName: 'Dr. Gyn One',
    registrationNumber: 'NMC-GYN-01',
    department: 'gynecology',
  });
  const docB = store.upsertAuthenticatedUserProfile('doctor', '9437220002', {
    fullName: 'Dr. Gyn Two',
    registrationNumber: 'NMC-GYN-02',
    department: 'gynecology',
  });
  store.updatePartnerStatusByAdmin(docA.data!.uid, 'approved');
  store.updatePartnerStatusByAdmin(docB.data!.uid, 'approved');

  const reqRes = store.createServiceRequest({
    requestId: 'VH-TEST-GYN-1',
    customerName: 'Sita Devi',
    customerPhone: '9437220099',
    serviceType: 'doctor_consultation',
    doctorDepartment: 'gynecology',
    address: 'Plot 18, Saheed Nagar, Bhubaneswar',
    pincode: '751007',
  });
  assert.equal(reqRes.ok, true);

  // Both approved Gynecology doctors initially see the open broadcast request
  assert.ok(
    store
      .getScopedStateForSession({ role: 'doctor', phone: '9437220001' })
      .requests.some((r) => r.requestId === 'VH-TEST-GYN-1')
  );
  assert.ok(
    store
      .getScopedStateForSession({ role: 'doctor', phone: '9437220002' })
      .requests.some((r) => r.requestId === 'VH-TEST-GYN-1')
  );

  // Doctor A accepts first -> succeeds
  const acceptA = store.acceptRequestExclusively('VH-TEST-GYN-1', 'doctor', '9437220001');
  assert.equal(acceptA.ok, true);

  // Doctor B tries to accept -> rejected with 409 Conflict
  const acceptB = store.acceptRequestExclusively('VH-TEST-GYN-1', 'doctor', '9437220002');
  assert.equal(acceptB.ok, false);
  assert.equal(acceptB.status, 409);

  // Doctor B's scoped state NO LONGER contains the request or any footprints
  assert.equal(
    store
      .getScopedStateForSession({ role: 'doctor', phone: '9437220002' })
      .requests.some((r) => r.requestId === 'VH-TEST-GYN-1'),
    false
  );

  // Admin STILL sees the request and full footprints
  const adminScoped = store.getScopedStateForSession({
    role: 'admin',
    phone: '9861312048',
  });
  assert.equal(adminScoped.authenticated, true);
  assert.equal(adminScoped.sessionRole, 'admin');
  const adminReq = adminScoped.requests.find((r) => r.requestId === 'VH-TEST-GYN-1');
  assert.ok(adminReq);
  assert.equal(adminReq?.acceptedByUid, docA.data!.uid);
  assert.ok((adminReq?.activityLog?.length || 0) >= 2);
});

test('all 5 customer request types (home treatment, delivery, dr consultation, icu, sample collection) route to Admin and matching approved partners across restarts', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vardaan-5svc-'));
  const storePath = path.join(tmpDir, 'vardaan-store.json');

  try {
    const store1 = createVardaanStore({ storePath });

    // Register & approve 1 Health Partner, 1 Delivery Partner, and 1 Gynecology Doctor
    const hp = store1.upsertAuthenticatedUserProfile('health_partner', '9437330001', {
      fullName: 'Nurse Ananya',
      registrationNumber: 'INC-5501',
    });
    const dp = store1.upsertAuthenticatedUserProfile('delivery_partner', '9437330002', {
      fullName: 'Rider Deepak',
      drivingLicenseNumber: 'OD02-5502',
    });
    const doc = store1.upsertAuthenticatedUserProfile('doctor', '9437330003', {
      fullName: 'Dr. Kavita',
      registrationNumber: 'NMC-5503',
      department: 'gynecology',
    });

    store1.updatePartnerStatusByAdmin(hp.data!.uid, 'approved');
    store1.updatePartnerStatusByAdmin(dp.data!.uid, 'approved');
    store1.updatePartnerStatusByAdmin(doc.data!.uid, 'approved');

    // Customer creates all 5 service types
    const customerPhone = '9437330099';
    store1.createServiceRequest({
      requestId: 'VH-5SVC-HT',
      customerName: 'Ramesh',
      customerPhone,
      serviceType: 'home_treatment',
      address: 'Plot 1, Patia',
      pincode: '751024',
    });
    store1.createServiceRequest({
      requestId: 'VH-5SVC-MD',
      customerName: 'Ramesh',
      customerPhone,
      serviceType: 'medicine_delivery',
      address: 'Plot 1, Patia',
      pincode: '751024',
    });
    store1.createServiceRequest({
      requestId: 'VH-5SVC-DC',
      customerName: 'Ramesh',
      customerPhone,
      serviceType: 'doctor_consultation',
      doctorDepartment: 'gynecology',
      address: 'Plot 1, Patia',
      pincode: '751024',
    });
    store1.createServiceRequest({
      requestId: 'VH-5SVC-ICU',
      customerName: 'Ramesh',
      customerPhone,
      serviceType: 'home_icu',
      address: 'Plot 1, Patia',
      pincode: '751024',
    });
    store1.createServiceRequest({
      requestId: 'VH-5SVC-LAB',
      customerName: 'Ramesh',
      customerPhone,
      serviceType: 'sample_collection',
      address: 'Plot 1, Patia',
      pincode: '751024',
    });

    // Reload from disk (simulates separate devices / fresh app launch)
    const store2 = createVardaanStore({ storePath });

    // Anonymous gets authenticated: false
    const anon = store2.getScopedStateForSession(null);
    assert.equal(anon.authenticated, false);
    assert.equal(anon.sessionRole, null);

    // Admin sees ALL 5
    const adminIds = store2
      .getScopedStateForSession({ role: 'admin', phone: '9861312048' })
      .requests.map((r) => r.requestId);
    for (const id of ['VH-5SVC-HT', 'VH-5SVC-MD', 'VH-5SVC-DC', 'VH-5SVC-ICU', 'VH-5SVC-LAB']) {
      assert.ok(adminIds.includes(id), `Admin missing ${id}`);
    }

    // Customer (even without an explicit profile row yet) has authenticated: true and sees all 5 own requests
    const custState = store2.getScopedStateForSession({ role: 'customer', phone: customerPhone });
    assert.equal(custState.authenticated, true);
    assert.equal(custState.sessionRole, 'customer');
    for (const id of ['VH-5SVC-HT', 'VH-5SVC-MD', 'VH-5SVC-DC', 'VH-5SVC-ICU', 'VH-5SVC-LAB']) {
      assert.ok(
        custState.requests.some((r) => r.requestId === id),
        `Customer missing ${id}`
      );
    }

    // Health Partner sees Home Treatment, Home ICU, and Lab Sample Collection (NOT Medicine Delivery or Dr Consultation)
    const hpIds = store2
      .getScopedStateForSession({ role: 'health_partner', phone: '9437330001' })
      .requests.map((r) => r.requestId);
    assert.ok(hpIds.includes('VH-5SVC-HT'));
    assert.ok(hpIds.includes('VH-5SVC-ICU'));
    assert.ok(hpIds.includes('VH-5SVC-LAB'));
    assert.equal(hpIds.includes('VH-5SVC-MD'), false);
    assert.equal(hpIds.includes('VH-5SVC-DC'), false);

    // Delivery Partner sees Medicine Delivery ONLY
    const dpIds = store2
      .getScopedStateForSession({ role: 'delivery_partner', phone: '9437330002' })
      .requests.map((r) => r.requestId);
    assert.ok(dpIds.includes('VH-5SVC-MD'));
    assert.equal(dpIds.includes('VH-5SVC-HT'), false);
    assert.equal(dpIds.includes('VH-5SVC-ICU'), false);

    // Gynecology Doctor sees Gynecology Doctor Consultation ONLY
    const docIds = store2
      .getScopedStateForSession({ role: 'doctor', phone: '9437330003' })
      .requests.map((r) => r.requestId);
    assert.ok(docIds.includes('VH-5SVC-DC'));
    assert.equal(docIds.includes('VH-5SVC-HT'), false);
    assert.equal(docIds.includes('VH-5SVC-MD'), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('reports, prescriptions, and medicine bills persist across restarts, enforce strict authorization, and appear in customer history', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vardaan-docs-'));
  const storePath = path.join(tmpDir, 'vardaan-store.json');

  try {
    const store1 = createVardaanStore({ storePath });
    const dp = store1.upsertAuthenticatedUserProfile('delivery_partner', '9437440001', {
      fullName: 'Rider Kiran',
      drivingLicenseNumber: 'OD02-440001',
    });
    const otherDp = store1.upsertAuthenticatedUserProfile('delivery_partner', '9437440002', {
      fullName: 'Rider Other',
      drivingLicenseNumber: 'OD02-440002',
    });
    store1.updatePartnerStatusByAdmin(dp.data!.uid, 'approved');
    store1.updatePartnerStatusByAdmin(otherDp.data!.uid, 'approved');

    store1.createServiceRequest({
      requestId: 'VH-DOC-100',
      customerName: 'Meera Nayak',
      customerPhone: '9437440099',
      serviceType: 'medicine_delivery',
      address: 'Plot 21, Kharavel Nagar',
      pincode: '751001',
    });

    // Rider Kiran accepts exclusively
    const accepted = store1.acceptRequestExclusively('VH-DOC-100', 'delivery_partner', '9437440001');
    assert.equal(accepted.ok, true);

    // Unassigned Rider Other is blocked (403)
    const blockedOther = store1.addRequestDocument('VH-DOC-100', 'delivery_partner', '9437440002', {
      category: 'medicine_bill',
      title: 'Unauthorized Bill',
      amountInr: 200,
    });
    assert.equal(blockedOther.ok, false);
    assert.equal(blockedOther.status, 403);

    // Customer cannot forge a medicine bill or lab report (403)
    const blockedCustBill = store1.addRequestDocument('VH-DOC-100', 'customer', '9437440099', {
      category: 'medicine_bill',
      title: 'Forged Bill',
      amountInr: 10,
    });
    assert.equal(blockedCustBill.ok, false);
    assert.equal(blockedCustBill.status, 403);

    // Unsafe HTML/script data URL is rejected (400)
    const badUrl = store1.addRequestDocument('VH-DOC-100', 'admin', '9861312048', {
      category: 'report',
      title: 'Bad Report',
      fileDataUrl: 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
    });
    assert.equal(badUrl.ok, false);
    assert.equal(badUrl.status, 400);

    // Accepted Delivery Partner attaches Medicine Bill -> 201
    const billRes = store1.addRequestDocument('VH-DOC-100', 'delivery_partner', '9437440001', {
      category: 'medicine_bill',
      title: 'Vardaan Pharmacy Bill',
      amountInr: 640,
      billNumber: 'INV-640',
      notes: 'Telma 40mg + Vitamin D3',
    });
    assert.equal(billRes.ok, true);
    assert.equal(billRes.status, 201);

    // Admin attaches Lab Report and Prescription -> 201
    const repRes = store1.addRequestDocument('VH-DOC-100', 'admin', '9861312048', {
      category: 'report',
      title: 'Complete Blood Count Report',
      notes: 'Hemoglobin 13.4 g/dL, WBC Normal',
    });
    assert.equal(repRes.ok, true);

    const rxRes = store1.addRequestDocument('VH-DOC-100', 'admin', '9861312048', {
      category: 'prescription',
      title: 'Dr. Follow-up Prescription',
      notes: 'Continue Telma 40mg OD',
    });
    assert.equal(rxRes.ok, true);

    // Reload from disk (simulates returning customer signing back in later)
    const store2 = createVardaanStore({ storePath });
    const custState = store2.getScopedStateForSession({
      role: 'customer',
      phone: '9437440099',
    });
    const custReq = custState.requests.find((r) => r.requestId === 'VH-DOC-100');
    assert.ok(custReq);
    assert.equal(custReq?.documents?.length, 3);
    assert.ok(custReq?.documents?.some((d) => d.category === 'medicine_bill' && d.amountInr === 640));
    assert.ok(custReq?.documents?.some((d) => d.category === 'report'));
    assert.ok(custReq?.documents?.some((d) => d.category === 'prescription'));

    // Unrelated customer does NOT see this request or its documents
    const otherCust = store2.getScopedStateForSession({
      role: 'customer',
      phone: '9437440088',
    });
    assert.equal(otherCust.requests.some((r) => r.requestId === 'VH-DOC-100'), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
