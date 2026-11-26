import test from 'node:test';
import assert from 'node:assert/strict';
import { ServiceRequestRecord, VardaanUser } from '../types/vardaan';
import {
  buildAcceptRequestPatch,
  doesDoctorMatchDepartment,
  getEligibleBroadcastRecipients,
  isRequestVisibleToUser,
} from './dispatchRouting';

const baseNow = Date.now();

const adminUser: VardaanUser = {
  uid: 'admin-1',
  role: 'admin',
  fullName: 'Vardaan Admin',
  phone: '9861312048',
  phoneVerified: true,
  email: 'admin@vardaanhealthservice.com',
  approvalStatus: 'approved',
  createdAtMs: baseNow,
  updatedAtMs: baseNow,
};

const customerUser: VardaanUser = {
  uid: 'cust-1',
  role: 'customer',
  fullName: 'Patient One',
  phone: '9876543210',
  phoneVerified: true,
  email: '',
  approvalStatus: 'approved',
  createdAtMs: baseNow,
  updatedAtMs: baseNow,
};

const dp1: VardaanUser = {
  uid: 'dp-1',
  role: 'delivery_partner',
  fullName: 'Rider One',
  phone: '9040119822',
  phoneVerified: true,
  email: '',
  approvalStatus: 'approved',
  drivingLicenseNumber: 'OD02-11111',
  createdAtMs: baseNow,
  updatedAtMs: baseNow,
};

const dp2: VardaanUser = {
  ...dp1,
  uid: 'dp-2',
  fullName: 'Rider Two',
  phone: '9040119823',
};

const hp1: VardaanUser = {
  uid: 'hp-1',
  role: 'health_partner',
  fullName: 'Nurse One',
  phone: '9861445012',
  phoneVerified: true,
  email: '',
  approvalStatus: 'approved',
  registrationNumber: 'INC-101',
  createdAtMs: baseNow,
  updatedAtMs: baseNow,
};

const hp2: VardaanUser = {
  ...hp1,
  uid: 'hp-2',
  fullName: 'Nurse Two',
  phone: '9861445013',
};

const gynDoc1: VardaanUser = {
  uid: 'doc-gyn-1',
  role: 'doctor',
  fullName: 'Dr. Meera (Gynecology)',
  phone: '9437001001',
  phoneVerified: true,
  email: '',
  approvalStatus: 'approved',
  registrationNumber: 'NMC-GYN-1',
  department: 'gynecology',
  specialization: 'Gynecology & Obstetrics',
  createdAtMs: baseNow,
  updatedAtMs: baseNow,
};

const gynDoc2: VardaanUser = {
  ...gynDoc1,
  uid: 'doc-gyn-2',
  fullName: 'Dr. Kavita (Gynaecology)',
  phone: '9437001002',
  department: undefined,
  specialization: 'MS Gynaecology & Maternity Care',
};

const diabDoc1: VardaanUser = {
  uid: 'doc-diab-1',
  role: 'doctor',
  fullName: 'Dr. Arvind (Diabetology)',
  phone: '9437002001',
  phoneVerified: true,
  email: '',
  approvalStatus: 'approved',
  registrationNumber: 'NMC-DIAB-1',
  department: 'diabetology_endocrinology',
  specialization: 'Diabetology & Thyroid Clinic',
  createdAtMs: baseNow,
  updatedAtMs: baseNow,
};

const endoDoc2: VardaanUser = {
  ...diabDoc1,
  uid: 'doc-endo-2',
  fullName: 'Dr. Sonal (Endocrinology)',
  phone: '9437002002',
  department: undefined,
  specialization: 'DM Endocrinology & Diabetes',
};

const allUsers = [
  adminUser,
  customerUser,
  dp1,
  dp2,
  hp1,
  hp2,
  gynDoc1,
  gynDoc2,
  diabDoc1,
  endoDoc2,
];

function makeRequest(
  overrides: Partial<ServiceRequestRecord>
): ServiceRequestRecord {
  return {
    requestId: 'VH-99001',
    customerId: customerUser.uid,
    customerName: customerUser.fullName,
    customerPhone: customerUser.phone,
    serviceType: 'medicine_delivery',
    address: 'Plot 12, Saheed Nagar, Bhubaneswar',
    pincode: '751007',
    notes: 'Urgent',
    status: 'requested',
    assignedPartnerId: '',
    assignedPartnerName: '',
    assignedPartnerRole: '',
    assignedDoctorId: '',
    assignedDoctorName: '',
    slaMinutes: 60,
    createdAtMs: baseNow,
    updatedAtMs: baseNow,
    ...overrides,
  };
}

test('medicine_delivery broadcasts to ALL approved delivery partners and locks exclusively upon accept', () => {
  const req = makeRequest({ serviceType: 'medicine_delivery' });

  const recipients = getEligibleBroadcastRecipients(req, allUsers);
  assert.deepEqual(
    recipients.map((u) => u.uid),
    ['dp-1', 'dp-2']
  );

  // Before accept: both delivery partners see it; health partners & doctors do not
  assert.equal(isRequestVisibleToUser(req, dp1), true);
  assert.equal(isRequestVisibleToUser(req, dp2), true);
  assert.equal(isRequestVisibleToUser(req, hp1), false);
  assert.equal(isRequestVisibleToUser(req, gynDoc1), false);

  // Rider 1 accepts
  const acceptRes = buildAcceptRequestPatch(req, dp1, baseNow + 1000);
  assert.equal(acceptRes.ok, true);
  const claimedReq: ServiceRequestRecord = { ...req, ...acceptRes.patch };

  // After accept: ONLY Rider 1, Customer, and Admin see it; Rider 2 sees ZERO footprints
  assert.equal(isRequestVisibleToUser(claimedReq, dp1), true);
  assert.equal(isRequestVisibleToUser(claimedReq, dp2), false);
  assert.equal(isRequestVisibleToUser(claimedReq, customerUser), true);
  assert.equal(isRequestVisibleToUser(claimedReq, adminUser), true);

  // Even after completion, Rider 2 still cannot see it or its footprints
  const completedReq: ServiceRequestRecord = { ...claimedReq, status: 'completed' };
  assert.equal(isRequestVisibleToUser(completedReq, dp1), true);
  assert.equal(isRequestVisibleToUser(completedReq, dp2), false);
  assert.equal(isRequestVisibleToUser(completedReq, adminUser), true);

  // Rider 2 cannot accept an already-claimed request
  const secondAccept = buildAcceptRequestPatch(claimedReq, dp2, baseNow + 2000);
  assert.equal(secondAccept.ok, false);
});

test('home_treatment broadcasts to ALL approved health partners and locks exclusively upon accept', () => {
  const req = makeRequest({ serviceType: 'home_treatment' });
  const recipients = getEligibleBroadcastRecipients(req, allUsers);
  assert.deepEqual(
    recipients.map((u) => u.uid),
    ['hp-1', 'hp-2']
  );

  assert.equal(isRequestVisibleToUser(req, hp1), true);
  assert.equal(isRequestVisibleToUser(req, hp2), true);
  assert.equal(isRequestVisibleToUser(req, dp1), false);

  const acceptRes = buildAcceptRequestPatch(req, hp2, baseNow + 1000);
  assert.equal(acceptRes.ok, true);
  const claimed: ServiceRequestRecord = { ...req, ...acceptRes.patch };

  assert.equal(isRequestVisibleToUser(claimed, hp2), true);
  assert.equal(isRequestVisibleToUser(claimed, hp1), false);
  assert.equal(isRequestVisibleToUser(claimed, adminUser), true);
});

test('doctor_consultation broadcasts ONLY to matching departmental doctors (Gynecology vs Diabetology/Endocrinology) and locks exclusively on accept', () => {
  const gynReq = makeRequest({
    requestId: 'VH-99002',
    serviceType: 'doctor_consultation',
    doctorDepartment: 'gynecology',
  });

  // Both Gynecology doctors (explicit department + specialization spelling "Gynaecology") receive broadcast
  assert.equal(doesDoctorMatchDepartment(gynDoc1, 'gynecology'), true);
  assert.equal(doesDoctorMatchDepartment(gynDoc2, 'gynecology'), true);
  assert.equal(doesDoctorMatchDepartment(diabDoc1, 'gynecology'), false);

  const gynRecipients = getEligibleBroadcastRecipients(gynReq, allUsers);
  assert.deepEqual(
    gynRecipients.map((u) => u.uid),
    ['doc-gyn-1', 'doc-gyn-2']
  );

  assert.equal(isRequestVisibleToUser(gynReq, gynDoc1), true);
  assert.equal(isRequestVisibleToUser(gynReq, gynDoc2), true);
  assert.equal(isRequestVisibleToUser(gynReq, diabDoc1), false);
  assert.equal(isRequestVisibleToUser(gynReq, endoDoc2), false);

  // Dr. Meera accepts Gynecology consultation -> disappears completely for Dr. Kavita, remains visible to Dr. Meera & Admin
  const gynAccept = buildAcceptRequestPatch(gynReq, gynDoc1, baseNow + 1000);
  assert.equal(gynAccept.ok, true);
  const claimedGyn: ServiceRequestRecord = { ...gynReq, ...gynAccept.patch };

  assert.equal(isRequestVisibleToUser(claimedGyn, gynDoc1), true);
  assert.equal(isRequestVisibleToUser(claimedGyn, gynDoc2), false);
  assert.equal(isRequestVisibleToUser(claimedGyn, adminUser), true);
  assert.equal(claimedGyn.activityLog?.length, 1);

  // Diabetes consultation broadcasts to BOTH Diabetology AND Endocrinology doctors, never Gynecology
  const diabReq = makeRequest({
    requestId: 'VH-99003',
    serviceType: 'doctor_consultation',
    doctorDepartment: 'diabetology_endocrinology',
  });
  const diabRecipients = getEligibleBroadcastRecipients(diabReq, allUsers);
  assert.deepEqual(
    diabRecipients.map((u) => u.uid),
    ['doc-diab-1', 'doc-endo-2']
  );
  assert.equal(isRequestVisibleToUser(diabReq, diabDoc1), true);
  assert.equal(isRequestVisibleToUser(diabReq, endoDoc2), true);
  assert.equal(isRequestVisibleToUser(diabReq, gynDoc1), false);
});
