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
  | 'home_icu'
  | 'sample_collection';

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
  specialization?: string;
  documentPhotoName?: string;
  documentPhotoDataUrl?: string;
  terminationReason?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ServiceRequestRecord {
  requestId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  serviceType: ServiceType;
  address: string;
  pincode: string;
  notes: string;
  prescriptionPhotoDataUrl?: string;
  status: RequestStatus;
  assignedPartnerId: string;
  assignedPartnerName: string;
  assignedPartnerRole: string;
  assignedDoctorId: string;
  assignedDoctorName: string;
  slaMinutes: 60;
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
  specialization: string;
  documentPhotoName: string;
  documentPhotoDataUrl: string;
}

export interface ServiceBookingPayload {
  serviceType: ServiceType;
  customerName: string;
  customerPhone: string;
  address: string;
  pincode: string;
  notes: string;
  prescriptionPhotoDataUrl?: string;
}
