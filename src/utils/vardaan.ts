import type {
  ApprovalStatus,
  RegistrationPayload,
  ServiceBookingPayload,
  ServiceType,
  UserRole,
  VardaanUser,
} from '../types/vardaan.ts';

export const VARDAAN_BRAND = {
  name: 'Vardaan Health',
  phoneRaw: '9861312048',
  whatsappNumber: '919861312048',
  phoneDisplay: '+91 98613 12048',
  email: 'vardaanhealthcare4@gmail.com',
  website: 'vardaanhealthservice.com',
  websiteUrl: 'https://vardaanhealthservice.com',
  slaMinutes: 60 as const,
};

export const ROLE_LABELS: Record<UserRole, string> = {
  customer: 'Customer',
  health_partner: 'Health Partner',
  delivery_partner: 'Delivery Partner',
  doctor: 'Doctor',
  admin: 'Admin',
};

export const SERVICE_CATALOG: {
  id: ServiceType;
  title: string;
  subtitle: string;
  slaLabel: string;
  startingFee: string;
  assignedRoleHint: UserRole;
  image: string;
  imageAlt: string;
  highlights: string[];
}[] = [
  {
    id: 'medicine_delivery',
    title: 'Medicine Home Delivery',
    subtitle: 'Verified prescription and OTC medicines delivered in tamper-sealed packs within 60 minutes.',
    slaLabel: 'Within 60 mins',
    startingFee: '₹49 express delivery',
    assignedRoleHint: 'delivery_partner',
    image: '/src/assets/images/vardaan_service_medicine_1795343723944.jpg',
    imageAlt: 'Tamper-sealed express pharmacy medicine kit with prescription packs and pulse oximeter',
    highlights: ['Cold-chain safe insulin & drops', 'Direct pharmacist check', '1-hour doorstep guarantee'],
  },
  {
    id: 'home_treatment',
    title: 'Home Treatment',
    subtitle: 'Registered nurses and doctors at your doorstep for IV drips, injections, wound dressing, and vitals care.',
    slaLabel: 'Within 60 mins',
    startingFee: 'From ₹499 / visit',
    assignedRoleHint: 'health_partner',
    image: '/src/assets/images/vardaan_hero_care_1795343726073.jpg',
    imageAlt: 'Indian doctor checking senior patient blood pressure at home in a sunlit living room',
    highlights: ['Registered clinical nurses', 'Doctor-supervised protocols', 'Sterile single-use kits'],
  },
  {
    id: 'doctor_consultation',
    title: 'Doctor Consultation',
    subtitle: 'Departmental specialist doctor consultation (Gynecology, Diabetology/Endocrinology, Cardiology, General & more) within 60 minutes.',
    slaLabel: 'Within 60 mins',
    startingFee: 'From ₹599 / consult',
    assignedRoleHint: 'doctor',
    image: '/src/assets/images/vardaan_hero_care_1795343726073.jpg',
    imageAlt: 'Specialist Indian doctor consulting with patient at home',
    highlights: ['Routed to matching department doctors', 'Gynecology, Diabetes, Heart & General', 'Verified NMC/SMC registered physicians'],
  },
  {
    id: 'home_icu',
    title: 'Home ICU Setup',
    subtitle: 'Rapid hospital-grade ICU setup at home with cardiac monitor, oxygen concentrator, and critical-care staff.',
    slaLabel: 'Within 60 mins',
    startingFee: 'Custom care plan',
    assignedRoleHint: 'health_partner',
    image: '/src/assets/images/vardaan_service_home_icu_1795343724544.jpg',
    imageAlt: 'Sunlit bedroom configured as a Home ICU with multiparameter cardiac monitor and oxygen concentrator',
    highlights: ['24×7 critical care monitoring', 'Doctor tele & home rounds', 'Biomedical equipment dispatch'],
  },
  {
    id: 'sample_collection',
    title: 'Lab Sample Collection',
    subtitle: 'Certified phlebotomist doorstep collection for blood, urine, and diagnostic panels in sterile cold-chain kits.',
    slaLabel: 'Within 60 mins',
    startingFee: 'From ₹299 / panel',
    assignedRoleHint: 'health_partner',
    image: '/src/assets/images/vardaan_service_lab_1795343733566.jpg',
    imageAlt: 'Sterile diagnostic home lab sample collection kit with vacutainer tubes and insulated cold-chain box',
    highlights: ['NABL-partnered labs', 'Barcoded sterile vacutainers', 'Digital reports on WhatsApp'],
  },
];

export function normalizeIndianMobile(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianMobile(raw: string): boolean {
  return /^[6-9]\d{9}$/.test(normalizeIndianMobile(raw));
}

export function generateSixDigitOtp(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return String(num);
}

export function verifyOtpCode(expected: string, entered: string): boolean {
  const cleanExpected = expected.trim();
  const cleanEntered = entered.trim();
  return cleanExpected.length === 6 && cleanExpected === cleanEntered;
}

export function initialApprovalStatusForRole(role: UserRole): ApprovalStatus {
  if (role === 'customer' || role === 'admin') {
    return 'approved';
  }
  return 'pending';
}

export function canPartnerAccessJobs(user: Pick<VardaanUser, 'role' | 'approvalStatus'>): boolean {
  if (user.role === 'customer' || user.role === 'admin') {
    return user.approvalStatus !== 'terminated';
  }
  return user.approvalStatus === 'approved';
}

export interface RegistrationValidationErrors {
  fullName?: string;
  phone?: string;
  registrationNumber?: string;
  drivingLicenseNumber?: string;
  documentPhoto?: string;
}

export function validateRegistrationPayload(
  payload: RegistrationPayload
): RegistrationValidationErrors {
  const errors: RegistrationValidationErrors = {};

  if (!payload.fullName.trim() || payload.fullName.trim().length < 2) {
    errors.fullName = 'Please enter your full name (minimum 2 characters).';
  }

  if (!isValidIndianMobile(payload.phone)) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number starting with 6–9.';
  }

  if (payload.role === 'doctor' || payload.role === 'health_partner') {
    if (!payload.registrationNumber.trim() || payload.registrationNumber.trim().length < 3) {
      errors.registrationNumber =
        payload.role === 'doctor'
          ? 'Medical Council Registration Number (NMC/SMC) is required.'
          : 'Clinical / Nursing / Paramedic Registration Number is required.';
    }
    if (!payload.documentPhotoName.trim()) {
      errors.documentPhoto = 'Please upload a photo of your registration certificate.';
    }
  }

  if (payload.role === 'delivery_partner') {
    if (!payload.drivingLicenseNumber.trim() || payload.drivingLicenseNumber.trim().length < 5) {
      errors.drivingLicenseNumber = 'Valid Driving License Number is required.';
    }
    if (!payload.documentPhotoName.trim()) {
      errors.documentPhoto = 'Please upload a photo of your Driving License.';
    }
  }

  return errors;
}

export interface BookingValidationErrors {
  customerName?: string;
  customerPhone?: string;
  address?: string;
  pincode?: string;
  doctorDepartment?: string;
}

export function validateServiceBooking(
  payload: ServiceBookingPayload
): BookingValidationErrors {
  const errors: BookingValidationErrors = {};

  if (payload.serviceType === 'doctor_consultation' && !payload.doctorDepartment) {
    errors.doctorDepartment =
      'Please select the medical department (e.g., Gynecology, Diabetology / Endocrinology).';
  }

  if (!payload.customerName.trim() || payload.customerName.trim().length < 2) {
    errors.customerName = 'Patient or contact name is required.';
  }

  if (!isValidIndianMobile(payload.customerPhone)) {
    errors.customerPhone = 'Enter a valid 10-digit mobile number.';
  }

  if (!payload.address.trim() || payload.address.trim().length < 8) {
    errors.address = 'Enter complete home address, flat/house number, and landmark.';
  }

  if (!/^[1-9]\d{5}$/.test(payload.pincode.trim())) {
    errors.pincode = 'Enter a valid 6-digit Indian PIN code.';
  }

  return errors;
}

export interface SlaStatus {
  remainingMs: number;
  formattedCountdown: string;
  state: 'on_track' | 'urgent' | 'breached' | 'completed';
}

export function computeSlaRemaining(
  createdAtMs: number,
  nowMs: number,
  status: string,
  slaMinutes = 60
): SlaStatus {
  if (status === 'completed' || status === 'cancelled') {
    return {
      remainingMs: 0,
      formattedCountdown: status === 'completed' ? 'Fulfilled' : 'Cancelled',
      state: 'completed',
    };
  }

  const deadlineMs = createdAtMs + slaMinutes * 60 * 1000;
  const remainingMs = deadlineMs - nowMs;

  if (remainingMs <= 0) {
    const overdueMins = Math.max(1, Math.floor(Math.abs(remainingMs) / 60000));
    return {
      remainingMs: 0,
      formattedCountdown: `+${overdueMins}m over 1hr SLA`,
      state: 'breached',
    };
  }

  const totalSeconds = Math.floor(remainingMs / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} left`;

  return {
    remainingMs,
    formattedCountdown: formatted,
    state: mins <= 15 ? 'urgent' : 'on_track',
  };
}

export function buildVardaanWhatsAppUrl(message: string): string {
  return `https://wa.me/${VARDAAN_BRAND.whatsappNumber}?text=${encodeURIComponent(message)}`;
}

export function getServiceLabel(serviceType: ServiceType): string {
  return SERVICE_CATALOG.find((s) => s.id === serviceType)?.title || serviceType;
}

export function generateRequestId(): string {
  return `VH-${Math.floor(10000 + Math.random() * 90000)}`;
}
