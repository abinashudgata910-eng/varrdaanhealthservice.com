import {
  PaymentSettlementRecord,
  ServiceRequestRecord,
  VardaanUser,
} from '../types/vardaan';
import { VARDAAN_UPI } from '../utils/settlements';

function makeDocumentSvgDataUrl(title: string, idNumber: string, holder: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="320" viewBox="0 0 520 320">
    <rect width="520" height="320" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="2"/>
    <rect x="20" y="20" width="480" height="54" rx="8" fill="#0F766E"/>
    <text x="38" y="53" fill="#FFFFFF" font-family="sans-serif" font-size="18" font-weight="700">${title}</text>
    <text x="38" y="114" fill="#475569" font-family="sans-serif" font-size="13">REGISTERED HOLDER</text>
    <text x="38" y="140" fill="#0F172A" font-family="sans-serif" font-size="22" font-weight="700">${holder}</text>
    <text x="38" y="186" fill="#475569" font-family="sans-serif" font-size="13">CREDENTIAL / LICENSE NUMBER</text>
    <text x="38" y="214" fill="#0F766E" font-family="monospace" font-size="22" font-weight="700">${idNumber}</text>
    <line x1="38" y1="246" x2="482" y2="246" stroke="#E2E8F0" stroke-width="1.5"/>
    <text x="38" y="278" fill="#64748B" font-family="sans-serif" font-size="12">Uploaded for Vardaan Health Admin Verification · vardaanhealthservice.com</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const now = Date.now();

export const SEED_USERS: VardaanUser[] = [
  {
    uid: 'admin-vardaan-01',
    role: 'admin',
    fullName: 'Vardaan Admin Desk',
    phone: '9861312048',
    phoneVerified: true,
    email: 'vardaanhealthcare4@gmail.com',
    approvalStatus: 'approved',
    createdAtMs: now - 86400000 * 30,
    updatedAtMs: now - 3600000,
  },
  {
    uid: 'doc-subhashree-01',
    role: 'doctor',
    fullName: 'Dr. Subhashree Panda',
    phone: '9437122048',
    phoneVerified: true,
    email: 'dr.subhashree@vardaanhealthservice.com',
    approvalStatus: 'approved',
    registrationNumber: 'NMC-OD-38419',
    specialization: 'Internal Medicine & Home ICU',
    documentPhotoName: 'nmc-certificate-subhashree.svg',
    documentPhotoDataUrl: makeDocumentSvgDataUrl(
      'STATE MEDICAL COUNCIL REGISTRATION',
      'NMC-OD-38419',
      'Dr. Subhashree Panda, MD'
    ),
    createdAtMs: now - 86400000 * 14,
    updatedAtMs: now - 86400000 * 2,
  },
  {
    uid: 'doc-rajeshwar-02',
    role: 'doctor',
    fullName: 'Dr. Rajeshwar Tripathy',
    phone: '9438291044',
    phoneVerified: true,
    email: 'dr.rajeshwar@vardaanhealthservice.com',
    approvalStatus: 'pending',
    registrationNumber: 'NMC-OD-51904',
    specialization: 'Critical Care & Emergency Medicine',
    documentPhotoName: 'medical-reg-rajeshwar.svg',
    documentPhotoDataUrl: makeDocumentSvgDataUrl(
      'MEDICAL REGISTRATION CERTIFICATE',
      'NMC-OD-51904',
      'Dr. Rajeshwar Tripathy, MBBS'
    ),
    createdAtMs: now - 3600000 * 3,
    updatedAtMs: now - 3600000 * 3,
  },
  {
    uid: 'hp-sunita-01',
    role: 'health_partner',
    fullName: 'Sunita Mohanty, RN',
    phone: '9861445012',
    phoneVerified: true,
    email: 'sunita.rn@vardaanhealthservice.com',
    approvalStatus: 'approved',
    registrationNumber: 'INC-OD-22914',
    specialization: 'Home ICU & IV Infusion Nursing',
    documentPhotoName: 'inc-nursing-sunita.svg',
    documentPhotoDataUrl: makeDocumentSvgDataUrl(
      'NURSING COUNCIL CERTIFICATE',
      'INC-OD-22914',
      'Sunita Mohanty, B.Sc Nursing'
    ),
    createdAtMs: now - 86400000 * 10,
    updatedAtMs: now - 86400000,
  },
  {
    uid: 'hp-prakash-02',
    role: 'health_partner',
    fullName: 'Prakash Behera',
    phone: '9776188234',
    phoneVerified: true,
    email: 'prakash.lab@vardaanhealthservice.com',
    approvalStatus: 'pending',
    registrationNumber: 'OSPM-77102',
    specialization: 'Certified Diagnostic Phlebotomist',
    documentPhotoName: 'paramedical-cert-prakash.svg',
    documentPhotoDataUrl: makeDocumentSvgDataUrl(
      'PARAMEDICAL REGISTRATION CERTIFICATE',
      'OSPM-77102',
      'Prakash Behera, DMLT'
    ),
    createdAtMs: now - 3600000 * 2,
    updatedAtMs: now - 3600000 * 2,
  },
  {
    uid: 'dp-rakesh-01',
    role: 'delivery_partner',
    fullName: 'Rakesh Sahoo',
    phone: '9040119822',
    phoneVerified: true,
    email: 'rakesh.delivery@vardaanhealthservice.com',
    approvalStatus: 'approved',
    drivingLicenseNumber: 'OD02-20190081421',
    specialization: 'Cold-Chain Express Pharmacy Rider',
    documentPhotoName: 'dl-rakesh-sahoo.svg',
    documentPhotoDataUrl: makeDocumentSvgDataUrl(
      'INDIAN UNION DRIVING LICENSE',
      'OD02-20190081421',
      'Rakesh Sahoo (MCWG / LMV)'
    ),
    createdAtMs: now - 86400000 * 12,
    updatedAtMs: now - 86400000,
  },
  {
    uid: 'dp-bikram-02',
    role: 'delivery_partner',
    fullName: 'Bikram Nayak',
    phone: '8895223410',
    phoneVerified: true,
    email: 'bikram.rider@vardaanhealthservice.com',
    approvalStatus: 'pending',
    drivingLicenseNumber: 'OD05-20220031908',
    specialization: 'Express Two-Wheeler Medicine Delivery',
    documentPhotoName: 'dl-bikram-nayak.svg',
    documentPhotoDataUrl: makeDocumentSvgDataUrl(
      'INDIAN UNION DRIVING LICENSE',
      'OD05-20220031908',
      'Bikram Nayak (MCWG)'
    ),
    createdAtMs: now - 3600000,
    updatedAtMs: now - 3600000,
  },
  {
    uid: 'cust-demo-01',
    role: 'customer',
    fullName: 'Abinash Udgata',
    phone: '9861312048',
    phoneVerified: true,
    email: 'abinashudgata910@gmail.com',
    approvalStatus: 'approved',
    createdAtMs: now - 86400000 * 5,
    updatedAtMs: now - 3600000,
  },
];

export const SEED_SERVICE_REQUESTS: ServiceRequestRecord[] = [
  {
    requestId: 'VH-40218',
    customerId: 'cust-demo-01',
    customerName: 'Abinash Udgata',
    customerPhone: '9861312048',
    serviceType: 'medicine_delivery',
    address: 'Plot 142, Saheed Nagar, Near Rupali Square, Bhubaneswar',
    pincode: '751007',
    notes: 'Telma 40mg (2 strips), Ecosprin 75mg, digital thermometer. Urgent evening dose.',
    paymentMethod: 'cod',
    status: 'en_route',
    assignedPartnerId: 'dp-rakesh-01',
    assignedPartnerName: 'Rakesh Sahoo',
    assignedPartnerRole: 'delivery_partner',
    assignedDoctorId: '',
    assignedDoctorName: '',
    slaMinutes: 60,
    createdAtMs: now - 14 * 60 * 1000,
    updatedAtMs: now - 6 * 60 * 1000,
  },
  {
    requestId: 'VH-40219',
    customerId: 'cust-demo-01',
    customerName: 'Sushma Patnaik',
    customerPhone: '9437055619',
    serviceType: 'home_icu',
    address: 'Flat 3B, Jaydev Vihar Residency, Bhubaneswar',
    pincode: '751013',
    notes: 'Post-discharge cardiac monitor, 5L oxygen concentrator, and ICU nurse shift setup.',
    paymentMethod: 'cod',
    status: 'assigned',
    assignedPartnerId: 'hp-sunita-01',
    assignedPartnerName: 'Sunita Mohanty, RN',
    assignedPartnerRole: 'health_partner',
    assignedDoctorId: 'doc-subhashree-01',
    assignedDoctorName: 'Dr. Subhashree Panda',
    slaMinutes: 60,
    createdAtMs: now - 22 * 60 * 1000,
    updatedAtMs: now - 10 * 60 * 1000,
  },
  {
    requestId: 'VH-40220',
    customerId: 'cust-demo-01',
    customerName: 'Debasis Mishra',
    customerPhone: '9861099214',
    serviceType: 'sample_collection',
    address: 'House 28, Patia Kanan Vihar Phase 2, Bhubaneswar',
    pincode: '751024',
    notes: 'Fasting HbA1c, Lipid Profile, CBC, and Thyroid panel for senior citizen.',
    paymentMethod: 'online_upi',
    status: 'requested',
    assignedPartnerId: '',
    assignedPartnerName: '',
    assignedPartnerRole: '',
    assignedDoctorId: '',
    assignedDoctorName: '',
    slaMinutes: 60,
    createdAtMs: now - 8 * 60 * 1000,
    updatedAtMs: now - 8 * 60 * 1000,
  },
];

export const SEED_SETTLEMENTS: PaymentSettlementRecord[] = [
  {
    settlementId: 'STL-1742001001-4821',
    settlementType: 'partner_cod_settlement',
    requestId: 'VH-40218',
    submittedByUid: 'dp-rakesh-01',
    submittedByName: 'Rakesh Sahoo',
    submittedByPhone: '9040119822',
    submittedByRole: 'delivery_partner',
    amountInr: 785,
    utrNumber: '432910884721',
    upiIdPaidTo: VARDAAN_UPI.upiId,
    notes: 'COD cash collected for Telma 40mg + thermometer delivery, settled via Union Bank QR.',
    status: 'pending_verification',
    createdAtMs: now - 45 * 60 * 1000,
    updatedAtMs: now - 45 * 60 * 1000,
  },
  {
    settlementId: 'STL-1742000800-3109',
    settlementType: 'partner_cod_settlement',
    requestId: 'VH-40219',
    submittedByUid: 'hp-sunita-01',
    submittedByName: 'Sunita Mohanty, RN',
    submittedByPhone: '9861445012',
    submittedByRole: 'health_partner',
    amountInr: 2500,
    utrNumber: '432899124508',
    upiIdPaidTo: VARDAAN_UPI.upiId,
    notes: 'Home ICU Day-1 COD deposit collected from patient family & transferred to vardaanhealthcare@uboi.',
    status: 'pending_verification',
    createdAtMs: now - 95 * 60 * 1000,
    updatedAtMs: now - 95 * 60 * 1000,
  },
  {
    settlementId: 'STL-1741995000-7740',
    settlementType: 'customer_online_upi',
    requestId: 'VH-40220',
    submittedByUid: 'cust-demo-01',
    submittedByName: 'Abinash Udgata',
    submittedByPhone: '9861312048',
    submittedByRole: 'customer',
    amountInr: 899,
    utrNumber: '432877654321',
    upiIdPaidTo: VARDAAN_UPI.upiId,
    notes: 'Paid online via Vardaan Health Union Bank UPI QR for Fasting HbA1c & Thyroid panel.',
    status: 'verified',
    verifiedByName: 'Vardaan Admin Desk',
    verifiedAtMs: now - 120 * 60 * 1000,
    adminNote: 'Confirmed in Union Bank of India statement.',
    createdAtMs: now - 150 * 60 * 1000,
    updatedAtMs: now - 120 * 60 * 1000,
  },
];

