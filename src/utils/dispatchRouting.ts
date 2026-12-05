import type {
  DoctorDepartment,
  RequestActivityFootprint,
  ServiceRequestRecord,
  ServiceType,
  UserRole,
  VardaanUser,
} from '../types/vardaan.ts';

export interface MedicalDepartmentMeta {
  id: DoctorDepartment;
  label: string;
  shortLabel: string;
  keywords: string[];
}

export const MEDICAL_DEPARTMENTS: MedicalDepartmentMeta[] = [
  {
    id: 'general_medicine',
    label: 'General Medicine & Internal Medicine',
    shortLabel: 'General Medicine',
    keywords: ['general', 'internal medicine', 'physician', 'fever', 'mbbs', 'md medicine'],
  },
  {
    id: 'gynecology',
    label: 'Gynecology & Obstetrics',
    shortLabel: 'Gynecology',
    keywords: ['gynec', 'gynaec', 'obstetric', 'obgyn', 'ob-gyn', 'maternity', 'women'],
  },
  {
    id: 'diabetology_endocrinology',
    label: 'Diabetology & Endocrinology',
    shortLabel: 'Diabetology / Endocrinology',
    keywords: ['diabet', 'endocrin', 'thyroid', 'insulin', 'hormone', 'sugar', 'metabolic'],
  },
  {
    id: 'cardiology',
    label: 'Cardiology (Heart & BP)',
    shortLabel: 'Cardiology',
    keywords: ['cardio', 'heart', 'ecg', 'hypertension', 'vascular'],
  },
  {
    id: 'pediatrics',
    label: 'Pediatrics & Child Care',
    shortLabel: 'Pediatrics',
    keywords: ['pediatr', 'paediatr', 'child', 'neonat', 'infant'],
  },
  {
    id: 'orthopedics',
    label: 'Orthopedics & Joint Care',
    shortLabel: 'Orthopedics',
    keywords: ['ortho', 'bone', 'joint', 'spine', 'fracture', 'musculo'],
  },
  {
    id: 'pulmonology_critical_care',
    label: 'Pulmonology & Critical Care / ICU',
    shortLabel: 'Pulmonology / ICU',
    keywords: ['pulmon', 'critical care', 'icu', 'respirat', 'chest', 'lung', 'emergency'],
  },
  {
    id: 'dermatology',
    label: 'Dermatology (Skin & Hair)',
    shortLabel: 'Dermatology',
    keywords: ['dermat', 'skin', 'hair', 'trichol'],
  },
  {
    id: 'neurology',
    label: 'Neurology',
    shortLabel: 'Neurology',
    keywords: ['neuro', 'brain', 'stroke', 'epilep', 'migraine'],
  },
];

const VALID_DEPARTMENTS = new Set<DoctorDepartment>(
  MEDICAL_DEPARTMENTS.map((d) => d.id)
);

export function isValidDoctorDepartment(raw: unknown): raw is DoctorDepartment {
  return VALID_DEPARTMENTS.has(String(raw || '').trim() as DoctorDepartment);
}

export function getDepartmentLabel(department?: DoctorDepartment | string): string {
  if (!department) return '';
  const match = MEDICAL_DEPARTMENTS.find((d) => d.id === department);
  return match ? match.label : String(department);
}

export function getDepartmentShortLabel(department?: DoctorDepartment | string): string {
  if (!department) return '';
  const match = MEDICAL_DEPARTMENTS.find((d) => d.id === department);
  return match ? match.shortLabel : String(department);
}

export function inferDoctorDepartment(
  user: Pick<VardaanUser, 'department' | 'specialization'>
): DoctorDepartment {
  if (user.department && isValidDoctorDepartment(user.department)) {
    return user.department;
  }
  const spec = (user.specialization || '').toLowerCase();
  if (spec) {
    for (const dept of MEDICAL_DEPARTMENTS) {
      if (dept.keywords.some((kw) => spec.includes(kw))) {
        return dept.id;
      }
    }
  }
  return 'general_medicine';
}

export function doesDoctorMatchDepartment(
  doctor: Pick<VardaanUser, 'role' | 'department' | 'specialization'>,
  requestedDepartment?: DoctorDepartment
): boolean {
  if (doctor.role !== 'doctor') return false;
  if (!requestedDepartment) return true;
  if (doctor.department && isValidDoctorDepartment(doctor.department)) {
    if (doctor.department === requestedDepartment) return true;
  }
  const spec = (doctor.specialization || '').toLowerCase();
  const targetMeta = MEDICAL_DEPARTMENTS.find((d) => d.id === requestedDepartment);
  if (targetMeta && spec && targetMeta.keywords.some((kw) => spec.includes(kw))) {
    return true;
  }
  return inferDoctorDepartment(doctor) === requestedDepartment;
}

export function getTargetPartnerRoleForService(
  serviceType: ServiceType
): 'delivery_partner' | 'health_partner' | 'doctor' {
  if (serviceType === 'medicine_delivery') return 'delivery_partner';
  if (serviceType === 'doctor_consultation') return 'doctor';
  return 'health_partner';
}

export function isRequestClaimed(request: ServiceRequestRecord): boolean {
  const targetRole = getTargetPartnerRoleForService(request.serviceType);
  if (targetRole === 'doctor') {
    return Boolean(request.assignedDoctorId || request.acceptedByUid);
  }
  return Boolean(request.assignedPartnerId || request.acceptedByUid);
}

export function isRequestOpenForBroadcast(request: ServiceRequestRecord): boolean {
  return request.status === 'requested' && !isRequestClaimed(request);
}

export function isRequestClaimedByUser(
  request: ServiceRequestRecord,
  user: Pick<VardaanUser, 'uid' | 'role'>
): boolean {
  if (user.role === 'doctor') {
    return (
      request.assignedDoctorId === user.uid ||
      (request.acceptedByUid === user.uid && request.acceptedByRole === 'doctor')
    );
  }
  return (
    request.assignedPartnerId === user.uid ||
    (request.acceptedByUid === user.uid && request.acceptedByRole === user.role)
  );
}

/**
 * Enforces broadcast-to-all respective partners while unclaimed, and STRICT exclusive
 * visibility once any partner accepts:
 * - Admin ALWAYS sees every request and all post-acceptance footprints.
 * - Customer ALWAYS sees their own requests.
 * - While unclaimed (`status === 'requested'` and no assignee), ALL approved partners
 *   matching the service type (or matching doctor department for doctor_consultation)
 *   see the broadcast and can accept.
 * - The moment ANY partner/doctor accepts, the request AND all subsequent footprints
 *   become visible EXCLUSIVELY to the accepting partner/doctor (plus Customer & Admin)
 *   and disappear completely for all other partners/doctors.
 */
export function isRequestVisibleToUser(
  request: ServiceRequestRecord,
  user: Pick<
    VardaanUser,
    'uid' | 'role' | 'phone' | 'approvalStatus' | 'department' | 'specialization'
  >
): boolean {
  if (user.approvalStatus === 'terminated' || user.approvalStatus === 'rejected') {
    return false;
  }

  if (user.role === 'admin') {
    return true;
  }

  if (user.role === 'customer') {
    const reqDigits = String(request.customerPhone || '').replace(/\D/g, '').slice(-10);
    const userDigits = String(user.phone || '').replace(/\D/g, '').slice(-10);
    return (
      request.customerId === user.uid ||
      (reqDigits.length === 10 && reqDigits === userDigits)
    );
  }

  if (user.approvalStatus !== 'approved') {
    return false;
  }

  const targetRole = getTargetPartnerRoleForService(request.serviceType);

  if (user.role === 'doctor') {
    // Already assigned/accepted by THIS doctor -> visible (exclusive)
    if (isRequestClaimedByUser(request, user)) {
      return true;
    }
    // Doctor consultation broadcast -> ONLY if unclaimed AND matching department
    if (request.serviceType === 'doctor_consultation') {
      if (!isRequestOpenForBroadcast(request)) {
        return false;
      }
      return doesDoctorMatchDepartment(user, request.doctorDepartment);
    }
    // Other clinical requests (e.g., Home ICU) only visible to doctors if explicitly assigned to them
    return false;
  }

  // Delivery Partner & Health Partner
  if (targetRole !== user.role) {
    return false;
  }

  // If already claimed by someone, ONLY the partner who accepted can see it or its footprints
  if (isRequestClaimed(request)) {
    return isRequestClaimedByUser(request, user);
  }

  // Cancelled or completed without this user -> hide from other partners
  if (request.status === 'cancelled' || request.status === 'completed') {
    return false;
  }

  // Unclaimed active broadcast -> visible to ALL approved partners of the matching role
  return request.status === 'requested';
}

export function getEligibleBroadcastRecipients(
  request: Pick<ServiceRequestRecord, 'serviceType' | 'doctorDepartment'>,
  users: VardaanUser[]
): VardaanUser[] {
  const targetRole = getTargetPartnerRoleForService(request.serviceType);
  return users.filter((u) => {
    if (u.approvalStatus !== 'approved') return false;
    if (u.role !== targetRole) return false;
    if (targetRole === 'doctor') {
      return doesDoctorMatchDepartment(u, request.doctorDepartment);
    }
    return true;
  });
}

export function canUserAcceptRequest(
  request: ServiceRequestRecord,
  user: Pick<
    VardaanUser,
    'uid' | 'role' | 'approvalStatus' | 'department' | 'specialization'
  >
): boolean {
  if (user.approvalStatus !== 'approved') return false;
  if (
    user.role !== 'delivery_partner' &&
    user.role !== 'health_partner' &&
    user.role !== 'doctor'
  ) {
    return false;
  }
  if (!isRequestOpenForBroadcast(request)) {
    return false;
  }
  const targetRole = getTargetPartnerRoleForService(request.serviceType);
  if (targetRole !== user.role) {
    return false;
  }
  if (user.role === 'doctor') {
    return doesDoctorMatchDepartment(user, request.doctorDepartment);
  }
  return true;
}

export function buildAcceptRequestPatch(
  request: ServiceRequestRecord,
  user: Pick<
    VardaanUser,
    'uid' | 'role' | 'fullName' | 'approvalStatus' | 'department' | 'specialization'
  >,
  nowMs: number = Date.now()
): { ok: true; patch: Partial<ServiceRequestRecord> } | { ok: false; error: string } {
  if (!canUserAcceptRequest(request, user)) {
    if (isRequestClaimed(request)) {
      return {
        ok: false,
        error:
          'This request has already been accepted by another partner and is now locked.',
      };
    }
    return {
      ok: false,
      error: 'Your account is not eligible to accept this request.',
    };
  }

  const footprint: RequestActivityFootprint = {
    timestampMs: nowMs,
    actorUid: user.uid,
    actorName: user.fullName,
    actorRole: user.role,
    action: 'accepted',
    status: 'assigned',
    note:
      user.role === 'doctor'
        ? `Accepted exclusively by ${user.fullName} (${getDepartmentShortLabel(
            request.doctorDepartment || inferDoctorDepartment(user)
          )}). Hidden from all other doctors.`
        : `Accepted exclusively by ${user.fullName}. Hidden from all other partners.`,
  };

  const prevLog = Array.isArray(request.activityLog) ? request.activityLog : [];

  if (user.role === 'doctor') {
    return {
      ok: true,
      patch: {
        assignedDoctorId: user.uid,
        assignedDoctorName: user.fullName,
        acceptedByUid: user.uid,
        acceptedByName: user.fullName,
        acceptedByRole: 'doctor',
        acceptedAtMs: nowMs,
        status: 'assigned',
        activityLog: [...prevLog, footprint],
        updatedAtMs: nowMs,
      },
    };
  }

  return {
    ok: true,
    patch: {
      assignedPartnerId: user.uid,
      assignedPartnerName: user.fullName,
      assignedPartnerRole: user.role,
      acceptedByUid: user.uid,
      acceptedByName: user.fullName,
      acceptedByRole: user.role,
      acceptedAtMs: nowMs,
      status: 'assigned',
      activityLog: [...prevLog, footprint],
      updatedAtMs: nowMs,
    },
  };
}

export function appendStatusFootprint(
  request: ServiceRequestRecord,
  actor: Pick<VardaanUser, 'uid' | 'fullName' | 'role'>,
  newStatus: ServiceRequestRecord['status'],
  action: RequestActivityFootprint['action'],
  note?: string,
  nowMs: number = Date.now()
): RequestActivityFootprint[] {
  const prevLog = Array.isArray(request.activityLog) ? request.activityLog : [];
  const entry: RequestActivityFootprint = {
    timestampMs: nowMs,
    actorUid: actor.uid,
    actorName: actor.fullName,
    actorRole: actor.role,
    action,
    status: newStatus,
    note,
  };
  return [...prevLog, entry];
}
