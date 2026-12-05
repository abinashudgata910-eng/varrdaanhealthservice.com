export type UserRole =
  | 'customer'
  | 'health_partner'
  | 'delivery_partner'
  | 'doctor'
  | 'admin';

export type ApprovalStatus = 'approved' | 'pending' | 'rejected' | 'terminated';

export type ServiceType =
  | 'medicine_delivery'
  | 'home_treatment'
  | 'doctor_consultation'
  | 'home_icu'
  | 'sample_collection';

export type DoctorDepartment =
  | 'general_medicine'
  | 'gynecology'
  | 'diabetology_endocrinology'
  | 'cardiology'
  | 'pediatrics'
  | 'orthopedics'
  | 'pulmonology_critical_care'
  | 'dermatology'
  | 'neurology';

export type RequestStatus =
  | 'requested'
  | 'assigned'
  | 'en_route'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export type AppView = 'home' | 'portal' | 'book' | 'contact';

export type AuthMethod = 'password';

export interface WhatsAppLoginVerification {
  sessionToken: string;
  verifiedPhone: string;
  authMethod: AuthMethod;
  verifiedAtMs: number;
}

export type RequestDocumentCategory = 'report' | 'prescription' | 'medicine_bill';

export interface RequestDocumentRecord {
  documentId: string;
  requestId: string;
  category: RequestDocumentCategory;
  title: string;
  notes?: string;
  amountInr?: number;
  billNumber?: string;
  fileName?: string;
  fileDataUrl?: string;
  uploadedByUid: string;
  uploadedByName: string;
  uploadedByRole: UserRole;
  createdAtMs: number;
}

export interface RequestActivityFootprint {
  timestampMs: number;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action:
    | 'created'
    | 'accepted'
    | 'assigned_by_admin'
    | 'status_updated'
    | 'document_added'
    | 'cancelled';
  status: RequestStatus;
  note?: string;
}

export interface VardaanUser {
  uid: string;
  role: UserRole;
  fullName: string;
  phone: string;
  phoneVerified: boolean;
  email: string;
  approvalStatus: ApprovalStatus;
  registrationNumber?: string;
  drivingLicenseNumber?: string;
  department?: DoctorDepartment;
  specialization?: string;
  documentPhotoName?: string;
  documentPhotoDataUrl?: string;
  terminationReason?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type PaymentMethod = 'online_upi' | 'cod';

export type SettlementType = 'customer_online_upi' | 'partner_cod_settlement';

export type SettlementStatus = 'pending_verification' | 'verified' | 'rejected';

export interface ServiceRequestRecord {
  requestId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  serviceType: ServiceType;
  doctorDepartment?: DoctorDepartment;
  address: string;
  pincode: string;
  latitude?: number;
  longitude?: number;
  notes: string;
  prescriptionPhotoDataUrl?: string;
  documents?: RequestDocumentRecord[];
  paymentMethod?: PaymentMethod;
  status: RequestStatus;
  assignedPartnerId: string;
  assignedPartnerName: string;
  assignedPartnerRole: string;
  assignedDoctorId: string;
  assignedDoctorName: string;
  acceptedByUid?: string;
  acceptedByName?: string;
  acceptedByRole?: UserRole | '';
  acceptedAtMs?: number;
  activityLog?: RequestActivityFootprint[];
  slaMinutes: 60;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PaymentSettlementRecord {
  settlementId: string;
  settlementType: SettlementType;
  requestId: string;
  submittedByUid: string;
  submittedByName: string;
  submittedByPhone: string;
  submittedByRole: UserRole;
  amountInr: number;
  utrNumber: string;
  upiIdPaidTo: string;
  notes: string;
  receiptPhotoName?: string;
  receiptPhotoDataUrl?: string;
  status: SettlementStatus;
  adminNote?: string;
  verifiedByName?: string;
  verifiedAtMs?: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface RegistrationPayload {
  role: UserRole;
  fullName: string;
  phone: string;
  email: string;
  registrationNumber: string;
  drivingLicenseNumber: string;
  department?: DoctorDepartment | '';
  specialization: string;
  documentPhotoName: string;
  documentPhotoDataUrl: string;
}

export interface ServiceBookingPayload {
  serviceType: ServiceType;
  doctorDepartment?: DoctorDepartment | '';
  customerName: string;
  customerPhone: string;
  address: string;
  pincode: string;
  notes: string;
  paymentMethod?: PaymentMethod;
  prescriptionPhotoDataUrl?: string;
}

