import fs from 'node:fs';
import path from 'node:path';
import {
  SEED_SERVICE_REQUESTS,
  SEED_SETTLEMENTS,
  SEED_USERS,
} from '../data/vardaanSeed.ts';
import type {
  ApprovalStatus,
  DoctorDepartment,
  PaymentSettlementRecord,
  RequestDocumentRecord,
  RequestStatus,
  ServiceRequestRecord,
  ServiceType,
  SettlementStatus,
  UserRole,
  VardaanUser,
} from '../types/vardaan.ts';
import {
  DOCUMENT_CATEGORY_LABELS,
  validateNewDocumentInput,
} from '../utils/customerHistory.ts';
import type { NewRequestDocumentInput } from '../utils/customerHistory.ts';
import {
  appendStatusFootprint,
  buildAcceptRequestPatch,
  canUserAcceptRequest,
  getDepartmentLabel,
  isRequestVisibleToUser,
  isValidDoctorDepartment,
} from '../utils/dispatchRouting.ts';
import { normalizeIndianPhone } from './whatsappService.ts';
import { ROLE_LABELS } from '../utils/vardaan.ts';
import { VARDAAN_UPI } from '../utils/settlements.ts';

interface PersistedVardaanStore {
  version: number;
  users: VardaanUser[];
  requests: ServiceRequestRecord[];
  settlements: PaymentSettlementRecord[];
}

export interface PublicDirectorySummary {
  approvedByRole: Record<'delivery_partner' | 'health_partner' | 'doctor', number>;
  approvedDoctorsByDepartment: Record<string, number>;
}

export interface ScopedStatePayload {
  authenticated: boolean;
  sessionRole: UserRole | null;
  users: VardaanUser[];
  requests: ServiceRequestRecord[];
  settlements: PaymentSettlementRecord[];
  publicSummary: PublicDirectorySummary;
  serverTimeMs: number;
}

export interface StoreActionResult<T = unknown> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

const VALID_SERVICE_TYPES = new Set<ServiceType>([
  'medicine_delivery',
  'home_treatment',
  'doctor_consultation',
  'home_icu',
  'sample_collection',
]);

const VALID_APPROVAL_STATUSES = new Set<ApprovalStatus>([
  'approved',
  'pending',
  'rejected',
  'terminated',
]);

const VALID_REQUEST_STATUSES = new Set<RequestStatus>([
  'requested',
  'assigned',
  'en_route',
  'in_progress',
  'completed',
  'cancelled',
]);

const VALID_SETTLEMENT_STATUSES = new Set<SettlementStatus>([
  'pending_verification',
  'verified',
  'rejected',
]);

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_SVG_UTF8_DATA_URL_RE = /^data:image\/svg\+xml;charset=utf-8,[A-Za-z0-9%._~-]+$/i;

function sanitizeOptionalImageDataUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > 200_000) return undefined;
  if (
    !SAFE_IMAGE_DATA_URL_RE.test(trimmed) &&
    !SAFE_SVG_UTF8_DATA_URL_RE.test(trimmed)
  ) {
    return undefined;
  }
  return trimmed;
}

function sanitizeSafeId(raw: unknown, fallbackPrefix: string): string {
  const s = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 96);
  return s.length >= 3 ? s : `${fallbackPrefix}-${Date.now()}`;
}

function cloneSeeds(): PersistedVardaanStore {
  return {
    version: 1,
    users: SEED_USERS.map((u) => ({ ...u })),
    requests: SEED_SERVICE_REQUESTS.map((r) => ({
      ...r,
      documents: r.documents ? r.documents.map((d) => ({ ...d })) : undefined,
      activityLog: r.activityLog ? r.activityLog.map((a) => ({ ...a })) : undefined,
    })),
    settlements: SEED_SETTLEMENTS.map((s) => ({ ...s })),
  };
}

function mergeSeedUsers(existing: VardaanUser[]): VardaanUser[] {
  const seen = new Set(existing.map((u) => u.uid));
  const missing = SEED_USERS.filter((s) => !seen.has(s.uid)).map((s) => ({ ...s }));
  return missing.length > 0 ? [...existing, ...missing] : existing;
}

export function createVardaanStore(options?: { storePath?: string }) {
  const storePath = options?.storePath;
  let state: PersistedVardaanStore = cloneSeeds();

  const loadFromDisk = () => {
    if (!storePath) return;
    try {
      if (!fs.existsSync(storePath)) return;
      const raw = fs.readFileSync(storePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedVardaanStore>;
      if (parsed && typeof parsed === 'object') {
        state = {
          version: 1,
          users: Array.isArray(parsed.users)
            ? mergeSeedUsers(parsed.users as VardaanUser[])
            : cloneSeeds().users,
          requests: Array.isArray(parsed.requests)
            ? (parsed.requests as ServiceRequestRecord[])
            : cloneSeeds().requests,
          settlements: Array.isArray(parsed.settlements)
            ? (parsed.settlements as PaymentSettlementRecord[])
            : cloneSeeds().settlements,
        };
      }
    } catch {
      state = cloneSeeds();
    }
  };

  const persistToDisk = () => {
    if (!storePath) return;
    try {
      fs.mkdirSync(path.dirname(storePath), { recursive: true });
      const tmpPath = `${storePath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), { mode: 0o600 });
      fs.renameSync(tmpPath, storePath);
    } catch {
      // Non-fatal in read-only test containers
    }
  };

  loadFromDisk();

  const computePublicSummary = (): PublicDirectorySummary => {
    const approvedByRole: PublicDirectorySummary['approvedByRole'] = {
      delivery_partner: 0,
      health_partner: 0,
      doctor: 0,
    };
    const approvedDoctorsByDepartment: Record<string, number> = {};

    for (const u of state.users) {
      if (u.approvalStatus !== 'approved') continue;
      if (
        u.role === 'delivery_partner' ||
        u.role === 'health_partner' ||
        u.role === 'doctor'
      ) {
        approvedByRole[u.role] += 1;
      }
      if (u.role === 'doctor') {
        const dept = u.department || 'general_medicine';
        approvedDoctorsByDepartment[dept] =
          (approvedDoctorsByDepartment[dept] || 0) + 1;
      }
    }
    return { approvedByRole, approvedDoctorsByDepartment };
  };

  const findUserByRoleAndPhone = (
    role: UserRole,
    phone: string
  ): VardaanUser | undefined => {
    const cleanPhone = normalizeIndianPhone(phone);
    if (!cleanPhone) return undefined;
    return state.users.find((u) => u.role === role && u.phone === cleanPhone);
  };

  /**
   * Registers or updates the authenticated caller's own profile on the server.
   * Security invariant: non-admin partners/doctors ALWAYS start as 'pending' on registration
   * and can NEVER self-approve or escalate their own approvalStatus.
   */
  const upsertAuthenticatedUserProfile = (
    sessionRole: UserRole,
    sessionPhone: string,
    rawInput: Partial<VardaanUser>
  ): StoreActionResult<VardaanUser> => {
    const cleanPhone = normalizeIndianPhone(sessionPhone);
    if (!cleanPhone) {
      return { ok: false, status: 400, error: 'Invalid mobile number in session.' };
    }

    const fullName = String(rawInput.fullName || '').trim().slice(0, 100);
    if (fullName.length < 2) {
      return { ok: false, status: 400, error: 'Full name must be at least 2 characters.' };
    }

    const existing = findUserByRoleAndPhone(sessionRole, cleanPhone);
    const now = Date.now();

    const registrationNumber =
      sessionRole === 'doctor' || sessionRole === 'health_partner'
        ? String(rawInput.registrationNumber || existing?.registrationNumber || '')
            .trim()
            .slice(0, 80)
        : undefined;

    const drivingLicenseNumber =
      sessionRole === 'delivery_partner'
        ? String(rawInput.drivingLicenseNumber || existing?.drivingLicenseNumber || '')
            .trim()
            .slice(0, 80)
        : undefined;

    if (
      (sessionRole === 'doctor' || sessionRole === 'health_partner') &&
      (!registrationNumber || registrationNumber.length < 3)
    ) {
      return {
        ok: false,
        status: 400,
        error: 'Valid registration number is required for partner/doctor approval.',
      };
    }

    if (
      sessionRole === 'delivery_partner' &&
      (!drivingLicenseNumber || drivingLicenseNumber.length < 5)
    ) {
      return {
        ok: false,
        status: 400,
        error: 'Valid driving license number is required for delivery partner approval.',
      };
    }

    const department: DoctorDepartment | undefined =
      sessionRole === 'doctor'
        ? isValidDoctorDepartment(rawInput.department)
          ? rawInput.department
          : existing?.department || 'general_medicine'
        : undefined;

    const documentPhotoName =
      String(rawInput.documentPhotoName || existing?.documentPhotoName || '')
        .trim()
        .slice(0, 160) || undefined;

    const incomingPhoto = sanitizeOptionalImageDataUrl(rawInput.documentPhotoDataUrl);
    const documentPhotoDataUrl = incomingPhoto || existing?.documentPhotoDataUrl;

    // Enforce server-authoritative approvalStatus:
    // - customer & admin -> approved
    // - doctor, health_partner, delivery_partner -> ALWAYS preserve existing server status, or start as 'pending'
    const enforcedApprovalStatus: ApprovalStatus =
      sessionRole === 'customer' || sessionRole === 'admin'
        ? 'approved'
        : existing?.approvalStatus || 'pending';

    const profile: VardaanUser = {
      uid: existing?.uid || sanitizeSafeId(rawInput.uid, `${sessionRole.slice(0, 4)}-${cleanPhone}`),
      role: sessionRole,
      fullName,
      phone: cleanPhone,
      phoneVerified: true,
      email: String(rawInput.email || existing?.email || '')
        .trim()
        .slice(0, 150),
      approvalStatus: enforcedApprovalStatus,
      registrationNumber,
      drivingLicenseNumber,
      department,
      specialization:
        String(rawInput.specialization || existing?.specialization || '')
          .trim()
          .slice(0, 100) || undefined,
      documentPhotoName,
      documentPhotoDataUrl,
      terminationReason: existing?.terminationReason,
      createdAtMs: existing?.createdAtMs || now,
      updatedAtMs: now,
    };

    state.users = [profile, ...state.users.filter((u) => u.uid !== profile.uid)];
    persistToDisk();
    return { ok: true, status: 200, data: profile };
  };

  /**
   * Admin-only partner/doctor approval, rejection, termination, or reactivation.
   */
  const updatePartnerStatusByAdmin = (
    uid: string,
    status: ApprovalStatus,
    reason?: string
  ): StoreActionResult<VardaanUser> => {
    if (!VALID_APPROVAL_STATUSES.has(status)) {
      return { ok: false, status: 400, error: 'Invalid approval status.' };
    }
    const target = state.users.find((u) => u.uid === uid);
    if (!target) {
      return { ok: false, status: 404, error: 'Partner/user profile not found.' };
    }
    if (target.role === 'admin') {
      return { ok: false, status: 403, error: 'Cannot alter Admin approval status.' };
    }

    const updated: VardaanUser = {
      ...target,
      approvalStatus: status,
      terminationReason:
        status === 'terminated' || status === 'rejected'
          ? String(reason || '').trim().slice(0, 300)
          : '',
      updatedAtMs: Date.now(),
    };
    state.users = state.users.map((u) => (u.uid === uid ? updated : u));
    persistToDisk();
    return { ok: true, status: 200, data: updated };
  };

  /**
   * Creates a new 1-hour service request (broadcasts to matching approved partners/departmental doctors).
   */
  const createServiceRequest = (
    rawInput: Partial<ServiceRequestRecord>
  ): StoreActionResult<ServiceRequestRecord> => {
    const serviceType = rawInput.serviceType as ServiceType;
    if (!VALID_SERVICE_TYPES.has(serviceType)) {
      return { ok: false, status: 400, error: 'Invalid healthcare service type.' };
    }

    const customerName = String(rawInput.customerName || '').trim().slice(0, 100);
    const customerPhone = normalizeIndianPhone(rawInput.customerPhone);
    const address = String(rawInput.address || '').trim().slice(0, 300);
    const pincode = String(rawInput.pincode || '').trim();

    if (customerName.length < 2) {
      return { ok: false, status: 400, error: 'Patient name must be at least 2 characters.' };
    }
    if (!customerPhone) {
      return { ok: false, status: 400, error: 'Valid 10-digit Indian mobile number is required.' };
    }
    if (address.length < 8) {
      return { ok: false, status: 400, error: 'Complete doorstep address is required.' };
    }
    if (!/^[1-9][0-9]{5}$/.test(pincode)) {
      return { ok: false, status: 400, error: 'Valid 6-digit Indian PIN code is required.' };
    }

    const doctorDepartment: DoctorDepartment | undefined =
      serviceType === 'doctor_consultation'
        ? isValidDoctorDepartment(rawInput.doctorDepartment)
          ? rawInput.doctorDepartment
          : 'general_medicine'
        : undefined;

    const now = Date.now();
    const requestId = sanitizeSafeId(rawInput.requestId, 'VH');
    const existing = state.requests.find((r) => r.requestId === requestId);
    if (existing) {
      return { ok: true, status: 200, data: existing };
    }

    const customerId = sanitizeSafeId(rawInput.customerId, `cust-${customerPhone}`);
    const broadcastNote =
      serviceType === 'medicine_delivery'
        ? 'Broadcasted to all approved Delivery Partners.'
        : serviceType === 'doctor_consultation'
          ? `Broadcasted to all approved ${getDepartmentLabel(doctorDepartment)} doctors.`
          : 'Broadcasted to all approved Health Partners.';

    const record: ServiceRequestRecord = {
      requestId,
      customerId,
      customerName,
      customerPhone,
      serviceType,
      doctorDepartment,
      address,
      pincode,
      latitude:
        typeof rawInput.latitude === 'number' && Number.isFinite(rawInput.latitude)
          ? rawInput.latitude
          : undefined,
      longitude:
        typeof rawInput.longitude === 'number' && Number.isFinite(rawInput.longitude)
          ? rawInput.longitude
          : undefined,
      notes: String(rawInput.notes || '').trim().slice(0, 600),
      paymentMethod: rawInput.paymentMethod === 'online_upi' ? 'online_upi' : 'cod',
      prescriptionPhotoDataUrl: sanitizeOptionalImageDataUrl(
        rawInput.prescriptionPhotoDataUrl
      ),
      status: 'requested',
      assignedPartnerId: '',
      assignedPartnerName: '',
      assignedPartnerRole: '',
      assignedDoctorId: '',
      assignedDoctorName: '',
      activityLog: [
        {
          timestampMs: now,
          actorUid: customerId,
          actorName: customerName,
          actorRole: 'customer',
          action: 'created',
          status: 'requested',
          note: broadcastNote,
        },
      ],
      slaMinutes: 60,
      createdAtMs: now,
      updatedAtMs: now,
    };

    state.requests = [record, ...state.requests];
    persistToDisk();
    return { ok: true, status: 201, data: record };
  };

  /**
   * Atomic exclusive first-to-accept lock by an approved partner or departmental doctor.
   */
  const acceptRequestExclusively = (
    requestId: string,
    sessionRole: UserRole,
    sessionPhone: string
  ): StoreActionResult<ServiceRequestRecord> => {
    const actor = findUserByRoleAndPhone(sessionRole, sessionPhone);
    if (!actor || actor.approvalStatus !== 'approved') {
      return {
        ok: false,
        status: 403,
        error: 'Only Admin-approved partners or doctors can accept 1-hour requests.',
      };
    }

    const existing = state.requests.find((r) => r.requestId === requestId);
    if (!existing) {
      return { ok: false, status: 404, error: 'Service request not found.' };
    }

    if (!canUserAcceptRequest(existing, actor)) {
      return {
        ok: false,
        status: 409,
        error:
          'This request has already been accepted by another partner or does not match your role/department.',
      };
    }

    const now = Date.now();
    const decision = buildAcceptRequestPatch(existing, actor, now);
    if (!decision.ok) {
      return { ok: false, status: 409, error: decision.error };
    }
    const updated: ServiceRequestRecord = {
      ...existing,
      ...decision.patch,
      updatedAtMs: now,
    };
    state.requests = state.requests.map((r) =>
      r.requestId === requestId ? updated : r
    );
    persistToDisk();
    return { ok: true, status: 200, data: updated };
  };

  /**
   * Updates request status / assignment with strict role authorization and audit footprints.
   */
  const updateServiceRequest = (
    requestId: string,
    sessionRole: UserRole,
    sessionPhone: string,
    patch: Partial<ServiceRequestRecord>
  ): StoreActionResult<ServiceRequestRecord> => {
    const existing = state.requests.find((r) => r.requestId === requestId);
    if (!existing) {
      return { ok: false, status: 404, error: 'Service request not found.' };
    }

    const cleanPhone = normalizeIndianPhone(sessionPhone);
    if (!cleanPhone) {
      return { ok: false, status: 400, error: 'Invalid session mobile number.' };
    }
    const actor: VardaanUser =
      findUserByRoleAndPhone(sessionRole, cleanPhone) || {
        uid: `${sessionRole.slice(0, 4)}-${cleanPhone}`,
        role: sessionRole,
        fullName:
          sessionRole === 'admin'
            ? 'Vardaan Admin Desk'
            : `${ROLE_LABELS[sessionRole]} ${cleanPhone.slice(-4)}`,
        phone: cleanPhone,
        phoneVerified: true,
        email: '',
        approvalStatus: 'approved',
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };

    const isAdmin = sessionRole === 'admin';
    const isOwningCustomer =
      sessionRole === 'customer' && existing.customerPhone === cleanPhone;
    const isAssignedAcceptor =
      actor.approvalStatus === 'approved' &&
      (existing.acceptedByUid === actor.uid ||
        existing.assignedPartnerId === actor.uid ||
        existing.assignedDoctorId === actor.uid);

    if (!isAdmin && !isOwningCustomer && !isAssignedAcceptor) {
      return {
        ok: false,
        status: 403,
        error: 'You are not authorized to update this service request.',
      };
    }

    const updatedAtMs = Date.now();
    const safePatch: Partial<ServiceRequestRecord> = { updatedAtMs };

    if (isAdmin) {
      if (patch.status && VALID_REQUEST_STATUSES.has(patch.status)) {
        safePatch.status = patch.status;
      }
      if (patch.assignedPartnerId !== undefined) {
        safePatch.assignedPartnerId = String(patch.assignedPartnerId || '').slice(0, 128);
        safePatch.assignedPartnerName = String(patch.assignedPartnerName || '').slice(0, 100);
        safePatch.assignedPartnerRole = (patch.assignedPartnerRole || '') as UserRole | '';
      }
      if (patch.assignedDoctorId !== undefined) {
        safePatch.assignedDoctorId = String(patch.assignedDoctorId || '').slice(0, 128);
        safePatch.assignedDoctorName = String(patch.assignedDoctorName || '').slice(0, 100);
      }
      if (patch.acceptedByUid !== undefined) {
        safePatch.acceptedByUid = String(patch.acceptedByUid || '').slice(0, 128) || undefined;
        safePatch.acceptedByName = String(patch.acceptedByName || '').slice(0, 100) || undefined;
        safePatch.acceptedByRole = (patch.acceptedByRole || undefined) as UserRole | undefined;
        safePatch.acceptedAtMs =
          typeof patch.acceptedAtMs === 'number' ? patch.acceptedAtMs : undefined;
      }
      if (typeof patch.notes === 'string') {
        safePatch.notes = patch.notes.trim().slice(0, 600);
      }
    } else if (isOwningCustomer) {
      if (existing.status !== 'requested' || patch.status !== 'cancelled') {
        return {
          ok: false,
          status: 403,
          error: 'Customers can only cancel an unclaimed request.',
        };
      }
      safePatch.status = 'cancelled';
    } else if (isAssignedAcceptor) {
      if (existing.status === 'completed' || existing.status === 'cancelled') {
        return { ok: false, status: 400, error: 'Completed or cancelled requests cannot be modified.' };
      }
      if (
        patch.status &&
        (patch.status === 'en_route' ||
          patch.status === 'in_progress' ||
          patch.status === 'completed')
      ) {
        safePatch.status = patch.status;
      }
      if (typeof patch.notes === 'string') {
        safePatch.notes = patch.notes.trim().slice(0, 600);
      }
    }

    const nextStatus = safePatch.status || existing.status;
    let nextActivityLog = existing.activityLog;
    if (safePatch.status === 'cancelled') {
      nextActivityLog = appendStatusFootprint(
        existing,
        actor,
        'cancelled',
        'cancelled',
        `Request cancelled by ${actor.fullName}.`,
        updatedAtMs
      );
    } else if (
      isAdmin &&
      (safePatch.assignedPartnerId !== undefined || safePatch.assignedDoctorId !== undefined)
    ) {
      const assignedLabel =
        safePatch.assignedDoctorName || safePatch.assignedPartnerName || 'Unassigned';
      nextActivityLog = appendStatusFootprint(
        existing,
        actor,
        nextStatus,
        'assigned_by_admin',
        `Admin updated assignment to ${assignedLabel}.`,
        updatedAtMs
      );
    } else if (safePatch.status && safePatch.status !== existing.status) {
      nextActivityLog = appendStatusFootprint(
        existing,
        actor,
        safePatch.status,
        'status_updated',
        `Status updated to ${safePatch.status.replace('_', ' ')} by ${actor.fullName}.`,
        updatedAtMs
      );
    }

    const updated: ServiceRequestRecord = {
      ...existing,
      ...safePatch,
      activityLog: nextActivityLog,
    };
    state.requests = state.requests.map((r) =>
      r.requestId === requestId ? updated : r
    );
    persistToDisk();
    return { ok: true, status: 200, data: updated };
  };

  /**
   * Attaches a Report, Prescription, or Medicine Bill to a service request so it appears
   * in the customer's History tab.
   * Authorization: ONLY Admin, OR an approved Partner/Doctor exclusively assigned/accepted
   * on this request, OR the owning Customer (prescriptions only).
   */
  const addRequestDocument = (
    requestId: string,
    sessionRole: UserRole,
    sessionPhone: string,
    rawInput: Partial<NewRequestDocumentInput>
  ): StoreActionResult<ServiceRequestRecord> => {
    const existing = state.requests.find((r) => r.requestId === requestId);
    if (!existing) {
      return { ok: false, status: 404, error: 'Service request not found.' };
    }

    const cleanPhone = normalizeIndianPhone(sessionPhone);
    if (!cleanPhone) {
      return { ok: false, status: 400, error: 'Invalid session mobile number.' };
    }

    const actor: VardaanUser =
      findUserByRoleAndPhone(sessionRole, cleanPhone) || {
        uid: `${sessionRole.slice(0, 4)}-${cleanPhone}`,
        role: sessionRole,
        fullName:
          sessionRole === 'admin'
            ? 'Vardaan Admin Desk'
            : `${ROLE_LABELS[sessionRole]} ${cleanPhone.slice(-4)}`,
        phone: cleanPhone,
        phoneVerified: true,
        email: '',
        approvalStatus: sessionRole === 'admin' || sessionRole === 'customer' ? 'approved' : 'pending',
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };

    const isAdmin = sessionRole === 'admin';
    const isOwningCustomer =
      sessionRole === 'customer' &&
      String(existing.customerPhone || '').replace(/\D/g, '').slice(-10) === cleanPhone;
    const isAssignedClinicianOrPartner =
      actor.approvalStatus === 'approved' &&
      (existing.acceptedByUid === actor.uid ||
        existing.assignedPartnerId === actor.uid ||
        existing.assignedDoctorId === actor.uid);

    if (!isAdmin && !isAssignedClinicianOrPartner && !isOwningCustomer) {
      return {
        ok: false,
        status: 403,
        error: 'You are not authorized to attach reports, prescriptions, or bills to this request.',
      };
    }

    const validated = validateNewDocumentInput(rawInput);
    if (!validated.ok) {
      return { ok: false, status: 400, error: validated.error };
    }

    if (isOwningCustomer && validated.normalized.category !== 'prescription') {
      return {
        ok: false,
        status: 403,
        error: 'Customers can only upload their own prescriptions. Reports and bills are issued by Vardaan doctors, partners, or Admin.',
      };
    }

    const existingDocs = Array.isArray(existing.documents) ? existing.documents : [];
    if (existingDocs.length >= 25) {
      return {
        ok: false,
        status: 400,
        error: 'Maximum document limit (25) reached for this request.',
      };
    }

    const safeFileDataUrl = sanitizeOptionalImageDataUrl(validated.normalized.fileDataUrl);
    if (validated.normalized.fileDataUrl && !safeFileDataUrl) {
      return {
        ok: false,
        status: 400,
        error: 'Attached file must be a valid PNG, JPEG, WebP, or SVG image under 200KB.',
      };
    }

    const now = Date.now();
    const docRecord: RequestDocumentRecord = {
      documentId: `DOC-${now}-${Math.floor(100 + Math.random() * 900)}`,
      requestId: existing.requestId,
      category: validated.normalized.category,
      title: validated.normalized.title,
      notes: validated.normalized.notes,
      amountInr: validated.normalized.amountInr,
      billNumber: validated.normalized.billNumber,
      fileName: validated.normalized.fileName,
      fileDataUrl: safeFileDataUrl,
      uploadedByUid: actor.uid,
      uploadedByName: actor.fullName,
      uploadedByRole: actor.role,
      createdAtMs: now,
    };

    const nextActivityLog = appendStatusFootprint(
      existing,
      actor,
      existing.status,
      'document_added',
      `Attached ${DOCUMENT_CATEGORY_LABELS[docRecord.category]}: "${docRecord.title}"${
        typeof docRecord.amountInr === 'number' ? ` (₹${docRecord.amountInr})` : ''
      }.`,
      now
    );

    const updated: ServiceRequestRecord = {
      ...existing,
      documents: [docRecord, ...existingDocs],
      activityLog: nextActivityLog,
      updatedAtMs: now,
    };

    state.requests = state.requests.map((r) =>
      r.requestId === requestId ? updated : r
    );
    persistToDisk();
    return { ok: true, status: 201, data: updated };
  };

  /**
   * Creates a customer UPI payment proof or partner COD settlement record.
   */
  const createSettlement = (
    rawInput: Partial<PaymentSettlementRecord>,
    session?: { role: UserRole; phone: string } | null
  ): StoreActionResult<PaymentSettlementRecord> => {
    const settlementType =
      rawInput.settlementType === 'partner_cod_settlement'
        ? 'partner_cod_settlement'
        : 'customer_online_upi';

    if (settlementType === 'partner_cod_settlement') {
      if (
        !session ||
        !['health_partner', 'delivery_partner', 'doctor', 'admin'].includes(session.role)
      ) {
        return {
          ok: false,
          status: 401,
          error: 'Partner or Admin sign-in required to submit COD settlement.',
        };
      }
    }

    const amountInr = Number(rawInput.amountInr);
    if (!Number.isFinite(amountInr) || amountInr < 1 || amountInr > 500_000) {
      return { ok: false, status: 400, error: 'Settlement amount must be between ₹1 and ₹5,00,000.' };
    }

    const utrNumber = String(rawInput.utrNumber || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 40);
    if (utrNumber.length < 6) {
      return { ok: false, status: 400, error: 'Valid UTR / UPI reference number is required.' };
    }

    const submittedByPhone = normalizeIndianPhone(
      session ? session.phone : rawInput.submittedByPhone
    );
    if (!submittedByPhone) {
      return { ok: false, status: 400, error: 'Valid 10-digit Indian mobile number is required.' };
    }

    const now = Date.now();
    const settlementId = sanitizeSafeId(rawInput.settlementId, 'SET');
    const existing = state.settlements.find((s) => s.settlementId === settlementId);
    if (existing) {
      return { ok: true, status: 200, data: existing };
    }

    const submittedByRole: UserRole = session ? session.role : 'customer';
    const isAdmin = session?.role === 'admin';
    const profile = findUserByRoleAndPhone(submittedByRole, submittedByPhone);

    const record: PaymentSettlementRecord = {
      settlementId,
      settlementType,
      requestId: sanitizeSafeId(rawInput.requestId || 'COD-BATCH', 'COD-BATCH'),
      submittedByUid:
        profile?.uid ||
        sanitizeSafeId(rawInput.submittedByUid, `${submittedByRole.slice(0, 4)}-${submittedByPhone}`),
      submittedByName:
        String(rawInput.submittedByName || profile?.fullName || 'Vardaan User')
          .trim()
          .slice(0, 100) || 'Vardaan User',
      submittedByPhone,
      submittedByRole,
      amountInr: Math.round(amountInr * 100) / 100,
      utrNumber,
      upiIdPaidTo: String(rawInput.upiIdPaidTo || VARDAAN_UPI.upiId).trim().slice(0, 80),
      notes: String(rawInput.notes || '').trim().slice(0, 400),
      receiptPhotoName: String(rawInput.receiptPhotoName || '').trim().slice(0, 160) || undefined,
      receiptPhotoDataUrl: sanitizeOptionalImageDataUrl(rawInput.receiptPhotoDataUrl),
      status:
        isAdmin && rawInput.status && VALID_SETTLEMENT_STATUSES.has(rawInput.status)
          ? rawInput.status
          : 'pending_verification',
      adminNote: isAdmin ? String(rawInput.adminNote || '').trim().slice(0, 300) || undefined : undefined,
      verifiedByName: isAdmin
        ? String(rawInput.verifiedByName || '').trim().slice(0, 100) || undefined
        : undefined,
      createdAtMs: now,
      updatedAtMs: now,
    };

    state.settlements = [record, ...state.settlements];
    persistToDisk();
    return { ok: true, status: 201, data: record };
  };

  const updateSettlementByAdmin = (
    settlementId: string,
    status: SettlementStatus,
    adminNote?: string,
    verifiedByName?: string
  ): StoreActionResult<PaymentSettlementRecord> => {
    if (!VALID_SETTLEMENT_STATUSES.has(status)) {
      return { ok: false, status: 400, error: 'Invalid settlement status.' };
    }
    const target = state.settlements.find((s) => s.settlementId === settlementId);
    if (!target) {
      return { ok: false, status: 404, error: 'Settlement record not found.' };
    }

    const updated: PaymentSettlementRecord = {
      ...target,
      status,
      adminNote: String(adminNote || '').trim().slice(0, 300) || undefined,
      verifiedByName: String(verifiedByName || 'Vardaan Admin Desk').trim().slice(0, 100),
      updatedAtMs: Date.now(),
    };
    state.settlements = state.settlements.map((s) =>
      s.settlementId === settlementId ? updated : s
    );
    persistToDisk();
    return { ok: true, status: 200, data: updated };
  };

  const deleteSettlementByAdmin = (settlementId: string): StoreActionResult<null> => {
    const exists = state.settlements.some((s) => s.settlementId === settlementId);
    if (!exists) {
      return { ok: false, status: 404, error: 'Settlement record not found.' };
    }
    state.settlements = state.settlements.filter((s) => s.settlementId !== settlementId);
    persistToDisk();
    return { ok: true, status: 200, data: null };
  };

  /**
   * Role-scoped state sync:
   * - Unauthenticated: ZERO PII (only aggregate publicSummary counts)
   * - Admin: ALL users (sorted pending-first), ALL requests (with full footprints), ALL settlements
   * - Partner / Doctor: ONLY own profile + requests allowed by isRequestVisibleToUser + own settlements
   * - Customer: ONLY own profile + own requests + own settlements
   */
  const getScopedStateForSession = (
    session: { role: UserRole; phone: string } | null
  ): ScopedStatePayload => {
    const publicSummary = computePublicSummary();
    const serverTimeMs = Date.now();

    if (!session) {
      return {
        authenticated: false,
        sessionRole: null,
        users: [],
        requests: [],
        settlements: [],
        publicSummary,
        serverTimeMs,
      };
    }

    const cleanPhone = normalizeIndianPhone(session.phone);
    if (!cleanPhone) {
      return {
        authenticated: false,
        sessionRole: null,
        users: [],
        requests: [],
        settlements: [],
        publicSummary,
        serverTimeMs,
      };
    }

    if (session.role === 'admin') {
      const sortedUsers = [...state.users].sort((a, b) => {
        const aPending = a.approvalStatus === 'pending' ? 0 : 1;
        const bPending = b.approvalStatus === 'pending' ? 0 : 1;
        if (aPending !== bPending) return aPending - bPending;
        return b.createdAtMs - a.createdAtMs;
      });
      const sortedRequests = [...state.requests].sort(
        (a, b) => b.createdAtMs - a.createdAtMs
      );
      const sortedSettlements = [...state.settlements].sort(
        (a, b) => b.createdAtMs - a.createdAtMs
      );
      return {
        authenticated: true,
        sessionRole: 'admin',
        users: sortedUsers,
        requests: sortedRequests,
        settlements: sortedSettlements,
        publicSummary,
        serverTimeMs,
      };
    }

    const ownProfile = findUserByRoleAndPhone(session.role, cleanPhone);
    const effectiveUser: VardaanUser = ownProfile || {
      uid: `${session.role.slice(0, 4)}-${cleanPhone}`,
      role: session.role,
      fullName: `${ROLE_LABELS[session.role]} ${cleanPhone.slice(-4)}`,
      phone: cleanPhone,
      phoneVerified: true,
      email: '',
      approvalStatus: session.role === 'customer' ? 'approved' : 'pending',
      createdAtMs: serverTimeMs,
      updatedAtMs: serverTimeMs,
    };

    const visibleRequests = state.requests
      .filter((r) => isRequestVisibleToUser(r, effectiveUser))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const visibleRequestIds = new Set(visibleRequests.map((r) => r.requestId));

    const visibleSettlements = state.settlements
      .filter(
        (s) =>
          s.submittedByUid === effectiveUser.uid ||
          s.submittedByPhone === cleanPhone ||
          (session.role === 'customer' &&
            s.settlementType === 'customer_online_upi' &&
            visibleRequestIds.has(s.requestId))
      )
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    return {
      authenticated: true,
      sessionRole: session.role,
      users: ownProfile ? [ownProfile] : [],
      requests: visibleRequests,
      settlements: visibleSettlements,
      publicSummary,
      serverTimeMs,
    };
  };

  return {
    findUserByRoleAndPhone,
    upsertAuthenticatedUserProfile,
    updatePartnerStatusByAdmin,
    createServiceRequest,
    acceptRequestExclusively,
    updateServiceRequest,
    addRequestDocument,
    createSettlement,
    updateSettlementByAdmin,
    deleteSettlementByAdmin,
    getScopedStateForSession,
  };
}
