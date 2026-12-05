import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { ErrorBoundary } from './components/vardaan/ErrorBoundary';
import { GoogleMapsProvider } from './components/vardaan/GoogleMapsContext';
import { MobileBottomNav } from './components/vardaan/MobileBottomNav';
import { OfflineIndicator } from './components/vardaan/OfflineIndicator';
import { OtpAuthPortal } from './components/vardaan/OtpAuthPortal';
import { PrivacyPolicyModal } from './components/vardaan/PrivacyPolicyModal';
import { RoleWorkspace } from './components/vardaan/RoleWorkspace';
import { ServiceBookingView } from './components/vardaan/ServiceBookingView';
import { VardaanContact } from './components/vardaan/VardaanContact';
import { VardaanFooter } from './components/vardaan/VardaanFooter';
import { VardaanHeader } from './components/vardaan/VardaanHeader';
import { VardaanHome } from './components/vardaan/VardaanHome';
import {
  SEED_SERVICE_REQUESTS,
  SEED_SETTLEMENTS,
  SEED_USERS,
} from './data/vardaanSeed';
import { SelectedMapLocation } from './utils/mapsHelpers';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  AppView,
  ApprovalStatus,
  DoctorDepartment,
  PaymentSettlementRecord,
  ServiceRequestRecord,
  ServiceType,
  SettlementStatus,
  SettlementType,
  UserRole,
  VardaanUser,
  WhatsAppLoginVerification,
} from './types/vardaan';
import {
  fetchActiveSessionApi,
  logoutSessionApi,
} from './utils/authClient';
import {
  appendStatusFootprint,
  buildAcceptRequestPatch,
  getDepartmentLabel,
  getEligibleBroadcastRecipients,
  isRequestClaimedByUser,
  isRequestOpenForBroadcast,
  isRequestVisibleToUser,
  isValidDoctorDepartment,
} from './utils/dispatchRouting';
import { NewRequestDocumentInput } from './utils/customerHistory';
import {
  acceptServiceRequestApi,
  addRequestDocumentApi,
  createServiceRequestApi,
  createSettlementApi,
  deleteSettlementApi,
  fetchSyncedStateApi,
  PublicDirectorySummary,
  saveUserProfileApi,
  updatePartnerStatusApi,
  updateServiceRequestApi,
  updateSettlementStatusApi,
} from './utils/stateSyncClient';
import { VARDAAN_UPI } from './utils/settlements';
import { getServiceLabel, ROLE_LABELS } from './utils/vardaan';
import { sendWhatsAppNotificationApi } from './utils/whatsappClient';

const USERS_STORAGE_KEY = 'vardaan_users_v1';
const REQUESTS_STORAGE_KEY = 'vardaan_requests_v1';
const SETTLEMENTS_STORAGE_KEY = 'vardaan_settlements_v1';
// Stores ONLY a non-secret active profile pointer (uid, role, phone — never tokens or passwords)
const ACTIVE_DEVICE_USER_KEY = 'vardaan_active_device_user_v1';
const BOOTSTRAPPED_ADMIN_EMAILS = new Set([
  'abinashudgata910@gmail.com',
  'vardaanhealthcare4@gmail.com',
]);
const BOOTSTRAPPED_ADMIN_PHONES = new Set(['+919861312048']);

interface ActiveDevicePointer {
  uid: string;
  role: UserRole;
  phone: string;
}

function readActiveDevicePointer(): ActiveDevicePointer | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_DEVICE_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveDevicePointer>;
    if (
      typeof parsed.uid === 'string' &&
      parsed.uid &&
      typeof parsed.role === 'string' &&
      typeof parsed.phone === 'string'
    ) {
      return {
        uid: parsed.uid,
        role: parsed.role as UserRole,
        phone: parsed.phone,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function saveActiveDevicePointer(user: VardaanUser): void {
  try {
    const pointer: ActiveDevicePointer = {
      uid: user.uid,
      role: user.role,
      phone: user.phone,
    };
    window.localStorage.setItem(ACTIVE_DEVICE_USER_KEY, JSON.stringify(pointer));
  } catch {
    // Ignore quota errors
  }
}

function clearActiveDevicePointer(): void {
  try {
    window.localStorage.removeItem(ACTIVE_DEVICE_USER_KEY);
  } catch {
    // Ignore storage errors
  }
}

function isVerifiedFirebaseUser(user: User | null): boolean {
  return Boolean(user && (user.emailVerified || user.phoneNumber));
}

function isBootstrappedAdminUser(user: User | null): boolean {
  if (!user) return false;
  const emailMatch = Boolean(
    user.emailVerified &&
      user.email &&
      BOOTSTRAPPED_ADMIN_EMAILS.has(user.email.toLowerCase())
  );
  const phoneMatch = Boolean(
    user.phoneNumber && BOOTSTRAPPED_ADMIN_PHONES.has(user.phoneNumber)
  );
  return emailMatch || phoneMatch;
}

const VIEW_SEO: Record<
  AppView,
  { path: string; title: string; description: string }
> = {
  home: {
    path: '/',
    title: 'Vardaan Health – 1-Hour Home Healthcare & Medicine Delivery',
    description:
      'Vardaan Health delivers medicines, home treatment, Home ICU setup, and lab sample collection within 1 hour. Call or WhatsApp +91 98613 12048.',
  },
  book: {
    path: '/book',
    title: 'Book 1-Hour Home Care – Vardaan Health',
    description:
      'Book 1-hour medicine home delivery, home treatment, Home ICU setup, or doorstep lab sample collection with Vardaan Health.',
  },
  portal: {
    path: '/portal',
    title: 'Role Portal & Sign In – Vardaan Health',
    description:
      'Secure Strong Password portal for Vardaan Health customers, verified doctors, health partners, delivery partners, and admin.',
  },
  contact: {
    path: '/contact',
    title: '24×7 Helpline & Contact – Vardaan Health',
    description:
      'Contact Vardaan Health at +91 98613 12048 or vardaanhealthcare4@gmail.com for 24×7 1-hour home healthcare and emergency dispatch.',
  },
};

function parseViewFromLocation(): AppView {
  const pathClean = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  if (pathClean === 'book' || pathClean === 'portal' || pathClean === 'contact') {
    return pathClean;
  }
  const hashClean = window.location.hash.replace(/^#/, '').trim().toLowerCase();
  if (hashClean === 'book' || hashClean === 'portal' || hashClean === 'contact') {
    return hashClean;
  }
  return 'home';
}

function loadStoredUsers(): VardaanUser[] {
  try {
    const raw = window.localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) return SEED_USERS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      // Ensure any newly introduced departmental seed doctors/users are merged without overwriting existing users
      const stored = parsed as VardaanUser[];
      const existingUids = new Set(stored.map((u) => u.uid));
      const missingSeeds = SEED_USERS.filter((u) => !existingUids.has(u.uid));
      return missingSeeds.length > 0 ? [...stored, ...missingSeeds] : stored;
    }
  } catch {
    // Fallback to seed users
  }
  return SEED_USERS;
}

function loadStoredRequests(): ServiceRequestRecord[] {
  try {
    const raw = window.localStorage.getItem(REQUESTS_STORAGE_KEY);
    if (!raw) return SEED_SERVICE_REQUESTS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as ServiceRequestRecord[];
    }
  } catch {
    // Fallback to seed requests
  }
  return SEED_SERVICE_REQUESTS;
}

function loadStoredSettlements(): PaymentSettlementRecord[] {
  try {
    const raw = window.localStorage.getItem(SETTLEMENTS_STORAGE_KEY);
    if (!raw) return SEED_SETTLEMENTS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as PaymentSettlementRecord[];
    }
  } catch {
    // Fallback to seed settlements
  }
  return SEED_SETTLEMENTS;
}

function toMillis(val: unknown, fallback: number): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return fallback;
}

function mergeByKey<T>(
  base: T[],
  incoming: T[],
  keyOf: (item: T) => string
): T[] {
  const map = new Map<string, T>();
  for (const item of base) map.set(keyOf(item), item);
  for (const item of incoming) map.set(keyOf(item), item);
  return Array.from(map.values());
}

function buildFirestoreUserPayload(user: VardaanUser, docUid: string) {
  const payload: Record<string, unknown> = {
    uid: docUid,
    role: user.role,
    fullName: user.fullName.trim().slice(0, 100),
    phone: user.phone,
    phoneVerified: Boolean(user.phoneVerified),
    email: (user.email || '').trim().slice(0, 150),
    approvalStatus: user.approvalStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (user.registrationNumber) {
    payload.registrationNumber = user.registrationNumber.trim().slice(0, 80);
  }
  if (user.drivingLicenseNumber) {
    payload.drivingLicenseNumber = user.drivingLicenseNumber.trim().slice(0, 80);
  }
  if (user.specialization) {
    payload.specialization = user.specialization.trim().slice(0, 100);
  }
  if (user.department && isValidDoctorDepartment(user.department)) {
    payload.department = user.department;
  }
  if (user.documentPhotoName) {
    payload.documentPhotoName = user.documentPhotoName.trim().slice(0, 160);
  }
  if (user.documentPhotoDataUrl) {
    payload.documentPhotoDataUrl = user.documentPhotoDataUrl.slice(0, 180000);
  }
  if (user.terminationReason) {
    payload.terminationReason = user.terminationReason.trim().slice(0, 300);
  }
  return payload;
}

function buildFirestoreRequestPayload(
  record: ServiceRequestRecord,
  cloudCustomerId: string
) {
  const payload: Record<string, unknown> = {
    requestId: record.requestId,
    customerId: cloudCustomerId,
    customerName: record.customerName.trim().slice(0, 100),
    customerPhone: record.customerPhone,
    serviceType: record.serviceType,
    address: record.address.trim().slice(0, 300),
    pincode: record.pincode.trim().slice(0, 6),
    notes: (record.notes || '').trim().slice(0, 600),
    status: 'requested',
    assignedPartnerId: (record.assignedPartnerId || '').slice(0, 128),
    assignedPartnerName: (record.assignedPartnerName || '').slice(0, 100),
    assignedPartnerRole: (record.assignedPartnerRole || '').slice(0, 32),
    assignedDoctorId: (record.assignedDoctorId || '').slice(0, 128),
    assignedDoctorName: (record.assignedDoctorName || '').slice(0, 100),
    slaMinutes: 60,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (record.doctorDepartment && isValidDoctorDepartment(record.doctorDepartment)) {
    payload.doctorDepartment = record.doctorDepartment;
  }
  if (record.acceptedByUid) {
    payload.acceptedByUid = record.acceptedByUid.slice(0, 128);
  }
  if (record.acceptedByName) {
    payload.acceptedByName = record.acceptedByName.slice(0, 100);
  }
  if (record.acceptedByRole) {
    payload.acceptedByRole = record.acceptedByRole.slice(0, 32);
  }
  if (typeof record.acceptedAtMs === 'number' && Number.isFinite(record.acceptedAtMs)) {
    payload.acceptedAtMs = record.acceptedAtMs;
  }
  if (record.prescriptionPhotoDataUrl) {
    payload.prescriptionPhotoDataUrl = record.prescriptionPhotoDataUrl.slice(0, 180000);
  }
  return payload;
}

function buildFirestoreSettlementPayload(
  record: PaymentSettlementRecord,
  cloudSubmitterUid: string
) {
  const payload: Record<string, unknown> = {
    settlementId: record.settlementId,
    settlementType: record.settlementType,
    requestId: (record.requestId || 'COD-BATCH').trim().slice(0, 64),
    submittedByUid: cloudSubmitterUid,
    submittedByName: record.submittedByName.trim().slice(0, 100),
    submittedByPhone: record.submittedByPhone,
    submittedByRole: record.submittedByRole,
    amountInr: Number(record.amountInr),
    utrNumber: record.utrNumber.trim().slice(0, 40),
    upiIdPaidTo: (record.upiIdPaidTo || VARDAAN_UPI.upiId).trim().slice(0, 80),
    notes: (record.notes || '').trim().slice(0, 400),
    status: record.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (record.receiptPhotoName) {
    payload.receiptPhotoName = record.receiptPhotoName.trim().slice(0, 160);
  }
  if (record.receiptPhotoDataUrl) {
    payload.receiptPhotoDataUrl = record.receiptPhotoDataUrl.slice(0, 180000);
  }
  if (record.adminNote) {
    payload.adminNote = record.adminNote.trim().slice(0, 300);
  }
  if (record.verifiedByName) {
    payload.verifiedByName = record.verifiedByName.trim().slice(0, 100);
  }
  return payload;
}

function mapFirestoreSettlementDoc(
  id: string,
  data: Record<string, unknown>
): PaymentSettlementRecord {
  return {
    settlementId: String(data.settlementId || id),
    settlementType:
      (data.settlementType as SettlementType) || 'partner_cod_settlement',
    requestId: String(data.requestId || 'COD-BATCH'),
    submittedByUid: String(data.submittedByUid || ''),
    submittedByName: String(data.submittedByName || ''),
    submittedByPhone: String(data.submittedByPhone || ''),
    submittedByRole: (data.submittedByRole as UserRole) || 'customer',
    amountInr: typeof data.amountInr === 'number' ? data.amountInr : 0,
    utrNumber: String(data.utrNumber || ''),
    upiIdPaidTo: String(data.upiIdPaidTo || VARDAAN_UPI.upiId),
    notes: String(data.notes || ''),
    receiptPhotoName: data.receiptPhotoName
      ? String(data.receiptPhotoName)
      : undefined,
    receiptPhotoDataUrl: data.receiptPhotoDataUrl
      ? String(data.receiptPhotoDataUrl)
      : undefined,
    status: (data.status as SettlementStatus) || 'pending_verification',
    adminNote: data.adminNote ? String(data.adminNote) : undefined,
    verifiedByName: data.verifiedByName
      ? String(data.verifiedByName)
      : undefined,
    createdAtMs: toMillis(data.createdAt, Date.now()),
    updatedAtMs: toMillis(data.updatedAt, Date.now()),
  };
}

function VardaanHealthApp() {
  const [activeView, setActiveView] = useState<AppView>(() =>
    parseViewFromLocation()
  );
  const [selectedService, setSelectedService] =
    useState<ServiceType>('medicine_delivery');
  const [preferredRole, setPreferredRole] = useState<UserRole>('customer');

  const [users, setUsers] = useState<VardaanUser[]>(() => loadStoredUsers());
  const [requests, setRequests] = useState<ServiceRequestRecord[]>(() =>
    loadStoredRequests()
  );
  const [settlements, setSettlements] = useState<PaymentSettlementRecord[]>(() =>
    loadStoredSettlements()
  );
  const [currentUserUid, setCurrentUserUid] = useState<string | null>(() => {
    const pointer = readActiveDevicePointer();
    return pointer ? pointer.uid : null;
  });
  const [whatsappSessionToken, setWhatsappSessionToken] = useState<string | null>(
    null
  );
  const [publicSummary, setPublicSummary] =
    useState<PublicDirectorySummary | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [draftMapLocation, setDraftMapLocation] =
    useState<SelectedMapLocation | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState<boolean>(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState<boolean>(
    () =>
      window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase() ===
      'privacy'
  );

  // Server-authoritative cross-device state sync (brings newly registered partner/doctor approval requests to Admin,
  // propagates Admin approvals/terminations to partners, and keeps broadcast/exclusive requests & settlements in sync)
  const syncFromServer = useCallback(
    async (tokenOverride?: string | null, expectedRole?: UserRole) => {
      const token =
        tokenOverride !== undefined ? tokenOverride : whatsappSessionToken;
      const synced = await fetchSyncedStateApi(token);
      if (!synced) return;

      if (synced.publicSummary) {
        setPublicSummary(synced.publicSummary);
      }

      if (!synced.authenticated) {
        return;
      }

      const resolvedRole = synced.sessionRole || expectedRole;
      const isAdminPayload =
        resolvedRole === 'admin' ||
        synced.users.length > 1 ||
        (synced.users.length === 1 && synced.users[0].role === 'admin');

      if (isAdminPayload) {
        if (synced.users.length > 0) {
          setUsers(synced.users);
        }
      } else if (synced.users.length > 0) {
        const ownProfile = synced.users[0];
        setUsers((prev) => {
          const filtered = prev.filter(
            (u) =>
              u.uid !== ownProfile.uid &&
              !(u.role === ownProfile.role && u.phone === ownProfile.phone)
          );
          return [ownProfile, ...filtered];
        });
        setCurrentUserUid(ownProfile.uid);
        saveActiveDevicePointer(ownProfile);
      }

      // ALWAYS sync authoritative role-scoped requests & settlements when authenticated
      setRequests(synced.requests);
      setSettlements(synced.settlements);
    },
    [whatsappSessionToken]
  );

  // Restore server-verified HttpOnly device session on startup/reopen (stays active until explicit Sign Out)
  useEffect(() => {
    let active = true;
    void fetchActiveSessionApi().then((session) => {
      if (!active || session === null) {
        // Offline / unreachable server: keep non-secret device pointer for offline PWA viewing
        return;
      }
      if (!session.authenticated || !session.phone || !session.role) {
        // Authoritative unauthenticated response (e.g. signed out or cleared cookies)
        clearActiveDevicePointer();
        setCurrentUserUid(null);
        setWhatsappSessionToken(null);
        // Fetch public non-PII approved partner counts for the booking page
        void fetchSyncedStateApi(null).then((pub) => {
          if (active && pub?.publicSummary) {
            setPublicSummary(pub.publicSummary);
          }
        });
        return;
      }

      const verifiedRole: UserRole = session.role;
      const verifiedPhone: string = session.phone;
      const pointer = readActiveDevicePointer();
      setWhatsappSessionToken(session.sessionToken || null);

      // When opening the installed app (or root '/') while already signed in as Admin, Partner, or Doctor,
      // land directly in their live Role Portal so approval queues and 1-hour requests show immediately.
      const pathClean = window.location.pathname
        .replace(/^\/+|\/+$/g, '')
        .toLowerCase();
      const isStandaloneApp =
        window.matchMedia?.('(display-mode: standalone)').matches ||
        (window.navigator as { standalone?: boolean }).standalone === true;
      if (
        pathClean === '' &&
        (verifiedRole !== 'customer' || isStandaloneApp)
      ) {
        setActiveView('portal');
        window.history.replaceState(null, '', '/portal');
      }

      if (session.user) {
        const serverUser = session.user;
        setUsers((prev) => {
          const filtered = prev.filter(
            (u) =>
              u.uid !== serverUser.uid &&
              !(u.role === serverUser.role && u.phone === serverUser.phone)
          );
          return [serverUser, ...filtered];
        });
        setCurrentUserUid(serverUser.uid);
        saveActiveDevicePointer(serverUser);
        void syncFromServer(session.sessionToken || null, verifiedRole);
        return;
      }

      setUsers((prev) => {
        const matched =
          (pointer
            ? prev.find(
                (u) =>
                  u.uid === pointer.uid &&
                  u.role === verifiedRole &&
                  u.phone === verifiedPhone
              )
            : undefined) ||
          prev.find((u) => u.role === verifiedRole && u.phone === verifiedPhone);

        if (matched) {
          setCurrentUserUid(matched.uid);
          saveActiveDevicePointer(matched);
          return prev;
        }

        // Reconstruct minimal verified profile if browser cache was cleared while HttpOnly cookie remained valid
        const now = Date.now();
        const restored: VardaanUser =
          verifiedRole === 'admin'
            ? {
                uid: `admin-${verifiedPhone}`,
                role: 'admin',
                fullName: 'Vardaan Admin Desk',
                phone: verifiedPhone,
                phoneVerified: true,
                email: 'vardaanhealthcare4@gmail.com',
                approvalStatus: 'approved',
                createdAtMs: now,
                updatedAtMs: now,
              }
            : {
                uid: `${verifiedRole.slice(0, 4)}-${verifiedPhone}`,
                role: verifiedRole,
                fullName: `${ROLE_LABELS[verifiedRole]} ${verifiedPhone.slice(-4)}`,
                phone: verifiedPhone,
                phoneVerified: true,
                email: '',
                approvalStatus: verifiedRole === 'customer' ? 'approved' : 'pending',
                createdAtMs: now,
                updatedAtMs: now,
              };
        setCurrentUserUid(restored.uid);
        saveActiveDevicePointer(restored);
        return [restored, ...prev];
      });
      void syncFromServer(session.sessionToken || null, verifiedRole);
    });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live background sync while signed in: refreshes Admin approval queue & partner approval status across devices
  useEffect(() => {
    if (!currentUserUid) return;

    void syncFromServer();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncFromServer();
      }
    }, 5000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void syncFromServer();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [currentUserUid, syncFromServer]);

  // Real-time cross-tab synchronization so accepting a request in one tab immediately hides it in other open partner tabs
  useEffect(() => {
    const onStorageSync = (e: StorageEvent) => {
      if (e.key === REQUESTS_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            setRequests(parsed as ServiceRequestRecord[]);
          }
        } catch {
          // ignore invalid JSON
        }
      } else if (e.key === USERS_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            setUsers(parsed as VardaanUser[]);
          }
        } catch {
          // ignore invalid JSON
        }
      } else if (e.key === SETTLEMENTS_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            setSettlements(parsed as PaymentSettlementRecord[]);
          }
        } catch {
          // ignore invalid JSON
        }
      } else if (e.key === ACTIVE_DEVICE_USER_KEY && !e.newValue) {
        setCurrentUserUid(null);
        setWhatsappSessionToken(null);
      }
    };
    window.addEventListener('storage', onStorageSync);
    return () => window.removeEventListener('storage', onStorageSync);
  }, []);

  // Global listener for Tier 1 & Tier 2 Google Maps Platform quota exhaustion
  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
    };
  }, []);

  // 1-second live SLA countdown clock
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Persist local users and requests
  useEffect(() => {
    try {
      window.localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
    } catch {
      // Storage quota fallback
    }
  }, [users]);

  useEffect(() => {
    try {
      window.localStorage.setItem(REQUESTS_STORAGE_KEY, JSON.stringify(requests));
    } catch {
      // Storage quota fallback
    }
  }, [requests]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        SETTLEMENTS_STORAGE_KEY,
        JSON.stringify(settlements)
      );
    } catch {
      // Storage quota fallback
    }
  }, [settlements]);

  // Path + legacy hash navigation listener
  useEffect(() => {
    const onLocationChange = () => setActiveView(parseViewFromLocation());
    window.addEventListener('popstate', onLocationChange);
    window.addEventListener('hashchange', onLocationChange);
    return () => {
      window.removeEventListener('popstate', onLocationChange);
      window.removeEventListener('hashchange', onLocationChange);
    };
  }, []);

  // Sync per-page SEO title, meta description, canonical URL, and og:url for Google indexing
  useEffect(() => {
    const seo = VIEW_SEO[activeView];
    document.title = seo.title;

    const canonicalUrl = `${window.location.origin}${seo.path}`;
    const canonicalEl = document.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]'
    );
    if (canonicalEl) {
      canonicalEl.href = canonicalUrl;
    }

    const updateMeta = (selector: string, content: string) => {
      const el = document.querySelector<HTMLMetaElement>(selector);
      if (el) el.content = content;
    };

    updateMeta('meta[name="description"]', seo.description);
    updateMeta('meta[property="og:title"]', seo.title);
    updateMeta('meta[property="og:description"]', seo.description);
    updateMeta('meta[property="og:url"]', canonicalUrl);
    updateMeta('meta[name="twitter:title"]', seo.title);
    updateMeta('meta[name="twitter:description"]', seo.description);
  }, [activeView]);

  // Firebase Auth state observer
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
    });
    return () => unsubscribe();
  }, []);

  // Cloud Firestore real-time subscriptions when Google Cloud Sync is connected
  useEffect(() => {
    if (!isVerifiedFirebaseUser(firebaseUser) || !firebaseUser) {
      return;
    }

    const unsubscribers: (() => void)[] = [];
    const adminCloud = isBootstrappedAdminUser(firebaseUser);

    if (adminCloud) {
      unsubscribers.push(
        onSnapshot(
          collection(db, 'users'),
          (snap) => {
            const cloudUsers: VardaanUser[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                uid: String(data.uid || d.id),
                role: (data.role as UserRole) || 'customer',
                fullName: String(data.fullName || 'Vardaan User'),
                phone: String(data.phone || ''),
                phoneVerified: Boolean(data.phoneVerified),
                email: String(data.email || ''),
                approvalStatus: (data.approvalStatus as ApprovalStatus) || 'pending',
                registrationNumber: data.registrationNumber
                  ? String(data.registrationNumber)
                  : undefined,
                drivingLicenseNumber: data.drivingLicenseNumber
                  ? String(data.drivingLicenseNumber)
                  : undefined,
                specialization: data.specialization
                  ? String(data.specialization)
                  : undefined,
                department: isValidDoctorDepartment(data.department)
                  ? (data.department as DoctorDepartment)
                  : undefined,
                documentPhotoName: data.documentPhotoName
                  ? String(data.documentPhotoName)
                  : undefined,
                documentPhotoDataUrl: data.documentPhotoDataUrl
                  ? String(data.documentPhotoDataUrl)
                  : undefined,
                terminationReason: data.terminationReason
                  ? String(data.terminationReason)
                  : undefined,
                createdAtMs: toMillis(data.createdAt, Date.now()),
                updatedAtMs: toMillis(data.updatedAt, Date.now()),
              };
            });
            if (cloudUsers.length > 0) {
              setUsers((prev) => mergeByKey(prev, cloudUsers, (u) => u.uid));
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'users');
          }
        )
      );

      unsubscribers.push(
        onSnapshot(
          collection(db, 'serviceRequests'),
          (snap) => {
            const cloudReqs: ServiceRequestRecord[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                requestId: String(data.requestId || d.id),
                customerId: String(data.customerId || ''),
                customerName: String(data.customerName || ''),
                customerPhone: String(data.customerPhone || ''),
                serviceType: (data.serviceType as ServiceType) || 'medicine_delivery',
                doctorDepartment: isValidDoctorDepartment(data.doctorDepartment)
                  ? (data.doctorDepartment as DoctorDepartment)
                  : undefined,
                address: String(data.address || ''),
                pincode: String(data.pincode || ''),
                notes: String(data.notes || ''),
                prescriptionPhotoDataUrl: data.prescriptionPhotoDataUrl
                  ? String(data.prescriptionPhotoDataUrl)
                  : undefined,
                status: data.status || 'requested',
                assignedPartnerId: String(data.assignedPartnerId || ''),
                assignedPartnerName: String(data.assignedPartnerName || ''),
                assignedPartnerRole: (data.assignedPartnerRole || '') as UserRole | '',
                assignedDoctorId: String(data.assignedDoctorId || ''),
                assignedDoctorName: String(data.assignedDoctorName || ''),
                acceptedByUid: data.acceptedByUid ? String(data.acceptedByUid) : undefined,
                acceptedByName: data.acceptedByName ? String(data.acceptedByName) : undefined,
                acceptedByRole: (data.acceptedByRole || undefined) as UserRole | undefined,
                acceptedAtMs:
                  typeof data.acceptedAtMs === 'number' ? data.acceptedAtMs : undefined,
                slaMinutes: 60,
                createdAtMs: toMillis(data.createdAt, Date.now()),
                updatedAtMs: toMillis(data.updatedAt, Date.now()),
              };
            });
            if (cloudReqs.length > 0) {
              setRequests((prev) =>
                mergeByKey(prev, cloudReqs, (r) => r.requestId).sort(
                  (a, b) => b.createdAtMs - a.createdAtMs
                )
              );
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'serviceRequests');
          }
        )
      );
      unsubscribers.push(
        onSnapshot(
          collection(db, 'settlements'),
          (snap) => {
            const cloudSettlements = snap.docs.map((d) =>
              mapFirestoreSettlementDoc(d.id, d.data())
            );
            if (cloudSettlements.length > 0) {
              setSettlements((prev) =>
                mergeByKey(prev, cloudSettlements, (s) => s.settlementId).sort(
                  (a, b) => b.createdAtMs - a.createdAtMs
                )
              );
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'settlements');
          }
        )
      );
    } else {
      const ownRequestsQuery = query(
        collection(db, 'serviceRequests'),
        where('customerId', '==', firebaseUser.uid)
      );
      unsubscribers.push(
        onSnapshot(
          ownRequestsQuery,
          (snap) => {
            const cloudReqs: ServiceRequestRecord[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                requestId: String(data.requestId || d.id),
                customerId: String(data.customerId || ''),
                customerName: String(data.customerName || ''),
                customerPhone: String(data.customerPhone || ''),
                serviceType: (data.serviceType as ServiceType) || 'medicine_delivery',
                doctorDepartment: isValidDoctorDepartment(data.doctorDepartment)
                  ? (data.doctorDepartment as DoctorDepartment)
                  : undefined,
                address: String(data.address || ''),
                pincode: String(data.pincode || ''),
                notes: String(data.notes || ''),
                prescriptionPhotoDataUrl: data.prescriptionPhotoDataUrl
                  ? String(data.prescriptionPhotoDataUrl)
                  : undefined,
                status: data.status || 'requested',
                assignedPartnerId: String(data.assignedPartnerId || ''),
                assignedPartnerName: String(data.assignedPartnerName || ''),
                assignedPartnerRole: (data.assignedPartnerRole || '') as UserRole | '',
                assignedDoctorId: String(data.assignedDoctorId || ''),
                assignedDoctorName: String(data.assignedDoctorName || ''),
                acceptedByUid: data.acceptedByUid ? String(data.acceptedByUid) : undefined,
                acceptedByName: data.acceptedByName ? String(data.acceptedByName) : undefined,
                acceptedByRole: (data.acceptedByRole || undefined) as UserRole | undefined,
                acceptedAtMs:
                  typeof data.acceptedAtMs === 'number' ? data.acceptedAtMs : undefined,
                slaMinutes: 60,
                createdAtMs: toMillis(data.createdAt, Date.now()),
                updatedAtMs: toMillis(data.updatedAt, Date.now()),
              };
            });
            if (cloudReqs.length > 0) {
              setRequests((prev) =>
                mergeByKey(prev, cloudReqs, (r) => r.requestId).sort(
                  (a, b) => b.createdAtMs - a.createdAtMs
                )
              );
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'serviceRequests');
          }
        )
      );

      const ownSettlementsQuery = query(
        collection(db, 'settlements'),
        where('submittedByUid', '==', firebaseUser.uid)
      );
      unsubscribers.push(
        onSnapshot(
          ownSettlementsQuery,
          (snap) => {
            const cloudSettlements = snap.docs.map((d) =>
              mapFirestoreSettlementDoc(d.id, d.data())
            );
            if (cloudSettlements.length > 0) {
              setSettlements((prev) =>
                mergeByKey(prev, cloudSettlements, (s) => s.settlementId).sort(
                  (a, b) => b.createdAtMs - a.createdAtMs
                )
              );
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'settlements');
          }
        )
      );
    }

    return () => {
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [firebaseUser]);

  const navigate = useCallback((view: AppView) => {
    setActiveView(view);
    const targetPath = VIEW_SEO[view].path;
    if (window.location.pathname !== targetPath || window.location.hash) {
      window.history.pushState(null, '', targetPath);
    }
    window.scrollTo(0, 0);
  }, []);

  const handleBookService = useCallback(
    (serviceType: ServiceType) => {
      setSelectedService(serviceType);
      navigate('book');
    },
    [navigate]
  );

  const handleBookFromMapLocation = useCallback(
    (location: SelectedMapLocation) => {
      setDraftMapLocation(location);
      navigate('book');
    },
    [navigate]
  );

  const handleOpenPortal = useCallback(
    (role?: UserRole) => {
      if (role) {
        setPreferredRole(role);
      }
      navigate('portal');
    },
    [navigate]
  );

  const handleGoogleSync = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const handleLoginSuccess = useCallback(
    (user: VardaanUser, verification: WhatsAppLoginVerification) => {
      const verifiedUser: VardaanUser = {
        ...user,
        phone: verification.verifiedPhone || user.phone,
        phoneVerified: true,
        updatedAtMs: verification.verifiedAtMs,
      };

      setUsers((prev) => {
        const filtered = prev.filter(
          (u) =>
            u.uid !== verifiedUser.uid &&
            !(u.role === verifiedUser.role && u.phone === verifiedUser.phone)
        );
        return [verifiedUser, ...filtered];
      });

      setCurrentUserUid(verifiedUser.uid);
      setWhatsappSessionToken(verification.sessionToken);
      saveActiveDevicePointer(verifiedUser);
      setActiveView('portal');
      if (window.location.pathname !== '/portal') {
        window.history.replaceState(null, '', '/portal');
      }

      // Pull fresh role-scoped state from server immediately (e.g. pending partner approvals for Admin)
      void syncFromServer(verification.sessionToken, verifiedUser.role);

      const fbUser = auth.currentUser;
      if (isVerifiedFirebaseUser(fbUser) && fbUser) {
        const adminCloud = isBootstrappedAdminUser(fbUser);
        const targetUid = adminCloud ? verifiedUser.uid : fbUser.uid;
        if (adminCloud || verifiedUser.role !== 'admin') {
          void setDoc(
            doc(db, 'users', targetUid),
            buildFirestoreUserPayload(verifiedUser, targetUid),
            { merge: true }
          ).catch(() => {
            // Firestore sync is non-blocking for verified password login
          });
        }
      }

      window.scrollTo(0, 0);
    },
    [syncFromServer]
  );

  const handleSignOut = useCallback(() => {
    clearActiveDevicePointer();
    setCurrentUserUid(null);
    setWhatsappSessionToken(null);
    void logoutSessionApi();
  }, []);

  const handleRegisterUser = useCallback(
    async (
      newUser: VardaanUser,
      sessionTokenOverride?: string
    ): Promise<VardaanUser> => {
      const token = sessionTokenOverride ?? whatsappSessionToken;
      // Persist registration profile on the server immediately so Admin sees the approval request across devices
      const serverRes = await saveUserProfileApi(newUser, token);
      if (!serverRes.ok || !serverRes.user) {
        throw new Error(
          serverRes.error ||
            'Could not save your registration profile to Vardaan Health server. Please check your details and try again.'
        );
      }
      const persistedUser = serverRes.user;

      setUsers((prev) => {
        const filtered = prev.filter(
          (u) =>
            u.uid !== persistedUser.uid &&
            !(u.role === persistedUser.role && u.phone === persistedUser.phone)
        );
        return [persistedUser, ...filtered];
      });

      const fbUser = auth.currentUser;
      if (isVerifiedFirebaseUser(fbUser) && fbUser) {
        const adminCloud = isBootstrappedAdminUser(fbUser);
        const targetUid = adminCloud ? persistedUser.uid : fbUser.uid;
        if (adminCloud || persistedUser.role !== 'admin') {
          try {
            await setDoc(
              doc(db, 'users', targetUid),
              buildFirestoreUserPayload(persistedUser, targetUid),
              { merge: true }
            );
          } catch (error) {
            handleFirestoreError(error, OperationType.CREATE, `users/${targetUid}`);
          }
        }
      }

      if (
        persistedUser.role === 'doctor' ||
        persistedUser.role === 'health_partner' ||
        persistedUser.role === 'delivery_partner'
      ) {
        void sendWhatsAppNotificationApi(
          {
            eventType: 'partner_registered',
            toPhone: persistedUser.phone,
            partnerName: persistedUser.fullName,
            roleLabel: ROLE_LABELS[persistedUser.role],
            credentialId:
              persistedUser.drivingLicenseNumber ||
              persistedUser.registrationNumber ||
              'Submitted',
          },
          token
        );
      }

      return persistedUser;
    },
    [whatsappSessionToken]
  );

  const handleUpdatePartnerStatus = useCallback(
    async (uid: string, status: ApprovalStatus, reason?: string) => {
      const updatedAtMs = Date.now();
      const target = users.find((u) => u.uid === uid);

      setUsers((prev) =>
        prev.map((u) =>
          u.uid === uid
            ? {
                ...u,
                approvalStatus: status,
                terminationReason:
                  status === 'terminated' || status === 'rejected'
                    ? (reason || '').trim().slice(0, 300)
                    : '',
                updatedAtMs,
              }
            : u
        )
      );

      // Persist Admin approval / rejection / termination on server so the partner sees it immediately on their device
      const serverRes = await updatePartnerStatusApi(
        uid,
        status,
        reason,
        whatsappSessionToken
      );
      if (serverRes.ok && serverRes.user) {
        const serverUpdated = serverRes.user;
        setUsers((prev) =>
          prev.map((u) => (u.uid === serverUpdated.uid ? serverUpdated : u))
        );
      }

      const fbUser = auth.currentUser;
      if (target && isBootstrappedAdminUser(fbUser)) {
        try {
          const ref = doc(db, 'users', uid);
          await setDoc(
            ref,
            buildFirestoreUserPayload(
              {
                ...target,
                approvalStatus: status,
                terminationReason:
                  status === 'terminated' || status === 'rejected'
                    ? (reason || '').trim().slice(0, 300)
                    : '',
              },
              uid
            ),
            { merge: true }
          );
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
        }
      }
      if (
        target &&
        (status === 'approved' || status === 'rejected' || status === 'terminated')
      ) {
        void sendWhatsAppNotificationApi(
          {
            eventType: 'partner_status_changed',
            toPhone: target.phone,
            partnerName: target.fullName,
            roleLabel: ROLE_LABELS[target.role],
            approvalStatus: status,
            reason: (reason || '').trim().slice(0, 200),
          },
          whatsappSessionToken
        );
      }
    },
    [users, whatsappSessionToken]
  );

  const handleCreateRequest = useCallback(
    async (record: ServiceRequestRecord) => {
      const serverRes = await createServiceRequestApi(record);
      if (!serverRes.ok || !serverRes.request) {
        throw new Error(
          serverRes.error ||
            'Could not broadcast your 1-hour request to the dispatch server. Please verify your details and try again.'
        );
      }
      const savedReq = serverRes.request;
      setRequests((prev) => [
        savedReq,
        ...prev.filter((r) => r.requestId !== savedReq.requestId),
      ]);
      void syncFromServer();

      const fbUser = auth.currentUser;
      if (isVerifiedFirebaseUser(fbUser) && fbUser) {
        try {
          await setDoc(
            doc(db, 'serviceRequests', savedReq.requestId),
            buildFirestoreRequestPayload(savedReq, fbUser.uid)
          );
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.CREATE,
            `serviceRequests/${savedReq.requestId}`
          );
        }
      }

      void sendWhatsAppNotificationApi(
        {
          eventType: 'booking_created',
          toPhone: savedReq.customerPhone,
          requestId: savedReq.requestId,
          customerName: savedReq.customerName,
          serviceLabel: getServiceLabel(savedReq.serviceType),
          address: savedReq.address,
          pincode: savedReq.pincode,
        },
        whatsappSessionToken
      );

      // Broadcast WhatsApp alert to all eligible approved partners / departmental doctors
      const eligibleRecipients = getEligibleBroadcastRecipients(savedReq, users);
      const partnerPhones = eligibleRecipients
        .map((u) => u.phone)
        .filter(Boolean);
      if (partnerPhones.length > 0 && whatsappSessionToken) {
        void sendWhatsAppNotificationApi(
          {
            eventType: 'request_broadcast_partner',
            toPhone: partnerPhones[0],
            toPhones: partnerPhones,
            requestId: savedReq.requestId,
            serviceLabel: getServiceLabel(savedReq.serviceType),
            departmentLabel: savedReq.doctorDepartment
              ? getDepartmentLabel(savedReq.doctorDepartment)
              : undefined,
            address: savedReq.address,
            pincode: savedReq.pincode,
          },
          whatsappSessionToken
        );
      }
    },
    [syncFromServer, users, whatsappSessionToken]
  );

  const handleAcceptRequest = useCallback(
    async (
      requestId: string,
      actorUser: VardaanUser
    ): Promise<{ ok: boolean; error?: string }> => {
      const now = Date.now();
      const target = requests.find((r) => r.requestId === requestId);
      if (!target) {
        return { ok: false, error: 'Request not found.' };
      }

      const decision = buildAcceptRequestPatch(target, actorUser, now);
      if (!decision.ok) {
        return { ok: false, error: decision.error };
      }

      // Authoritative atomic first-to-accept lock on server
      const serverRes = await acceptServiceRequestApi(
        requestId,
        whatsappSessionToken
      );
      if (!serverRes.ok) {
        void syncFromServer();
        return {
          ok: false,
          error:
            serverRes.error ||
            'This request was already accepted by another partner and is no longer available.',
        };
      }

      const patch = decision.patch;
      const authoritativeReq = serverRes.request;
      setRequests((prev) =>
        prev.map((r) =>
          r.requestId === requestId
            ? authoritativeReq || { ...r, ...patch, updatedAtMs: now }
            : r
        )
      );

      const fbUser = auth.currentUser;
      if (isVerifiedFirebaseUser(fbUser) && fbUser) {
        const sanitizedPatch: Record<string, unknown> = {
          status: 'assigned',
          acceptedByUid: actorUser.uid.slice(0, 128),
          acceptedByName: actorUser.fullName.slice(0, 100),
          acceptedByRole: actorUser.role.slice(0, 32),
          acceptedAtMs: now,
          updatedAt: serverTimestamp(),
        };
        if (patch.assignedPartnerId !== undefined) {
          sanitizedPatch.assignedPartnerId = patch.assignedPartnerId.slice(0, 128);
          sanitizedPatch.assignedPartnerName = (patch.assignedPartnerName || '').slice(0, 100);
          sanitizedPatch.assignedPartnerRole = (patch.assignedPartnerRole || '').slice(0, 32);
        }
        if (patch.assignedDoctorId !== undefined) {
          sanitizedPatch.assignedDoctorId = patch.assignedDoctorId.slice(0, 128);
          sanitizedPatch.assignedDoctorName = (patch.assignedDoctorName || '').slice(0, 100);
        }
        try {
          await updateDoc(doc(db, 'serviceRequests', requestId), sanitizedPatch);
        } catch {
          // Seeded local-only records may not exist in Firestore yet
        }
      }

      void sendWhatsAppNotificationApi(
        {
          eventType: 'request_status_changed',
          toPhone: target.customerPhone,
          requestId: target.requestId,
          serviceLabel: getServiceLabel(target.serviceType),
          status: 'assigned',
          partnerName: patch.assignedPartnerName ?? target.assignedPartnerName,
          doctorName: patch.assignedDoctorName ?? target.assignedDoctorName,
        },
        whatsappSessionToken
      );

      return { ok: true };
    },
    [requests, syncFromServer, whatsappSessionToken]
  );

  const handleUpdateRequest = useCallback(
    async (
      requestId: string,
      patch: Partial<ServiceRequestRecord>,
      actorOverride?: VardaanUser
    ) => {
      const updatedAtMs = Date.now();
      const existing = requests.find((r) => r.requestId === requestId);
      const actor =
        actorOverride ||
        (currentUserUid ? users.find((u) => u.uid === currentUserUid) : undefined);

      let nextActivityLog = patch.activityLog;
      if (!nextActivityLog && existing && actor) {
        const nextStatus = patch.status || existing.status;
        if (patch.status === 'cancelled') {
          nextActivityLog = appendStatusFootprint(
            existing,
            actor,
            'cancelled',
            'cancelled',
            `Request cancelled by ${actor.fullName}.`,
            updatedAtMs
          );
        } else if (
          patch.assignedPartnerId !== undefined ||
          patch.assignedDoctorId !== undefined
        ) {
          const assignedLabel =
            patch.assignedDoctorName || patch.assignedPartnerName || 'Unassigned';
          nextActivityLog = appendStatusFootprint(
            existing,
            actor,
            nextStatus,
            'assigned_by_admin',
            `Admin updated assignment to ${assignedLabel}.`,
            updatedAtMs
          );
        } else if (patch.status && patch.status !== existing.status) {
          nextActivityLog = appendStatusFootprint(
            existing,
            actor,
            patch.status,
            'status_updated',
            `Status updated to ${patch.status.replace('_', ' ')} by ${actor.fullName}.`,
            updatedAtMs
          );
        }
      }

      setRequests((prev) =>
        prev.map((r) =>
          r.requestId === requestId
            ? {
                ...r,
                ...patch,
                ...(nextActivityLog ? { activityLog: nextActivityLog } : {}),
                updatedAtMs,
              }
            : r
        )
      );

      const serverRes = await updateServiceRequestApi(
        requestId,
        {
          ...patch,
          ...(nextActivityLog ? { activityLog: nextActivityLog } : {}),
        },
        whatsappSessionToken
      );
      if (serverRes.ok && serverRes.request) {
        const savedReq = serverRes.request;
        setRequests((prev) =>
          prev.map((r) => (r.requestId === savedReq.requestId ? savedReq : r))
        );
      }

      const fbUser = auth.currentUser;
      if (isBootstrappedAdminUser(fbUser)) {
        const sanitizedPatch: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (patch.status) sanitizedPatch.status = patch.status;
        if (patch.assignedPartnerId !== undefined) {
          sanitizedPatch.assignedPartnerId = patch.assignedPartnerId.slice(0, 128);
        }
        if (patch.assignedPartnerName !== undefined) {
          sanitizedPatch.assignedPartnerName = patch.assignedPartnerName.slice(0, 100);
        }
        if (patch.assignedPartnerRole !== undefined) {
          sanitizedPatch.assignedPartnerRole = patch.assignedPartnerRole.slice(0, 32);
        }
        if (patch.assignedDoctorId !== undefined) {
          sanitizedPatch.assignedDoctorId = patch.assignedDoctorId.slice(0, 128);
        }
        if (patch.assignedDoctorName !== undefined) {
          sanitizedPatch.assignedDoctorName = patch.assignedDoctorName.slice(0, 100);
        }
        if (patch.notes !== undefined) {
          sanitizedPatch.notes = patch.notes.slice(0, 600);
        }

        try {
          await updateDoc(doc(db, 'serviceRequests', requestId), sanitizedPatch);
        } catch {
          // Seeded local-only records may not exist in Firestore yet
        }
      }

      if (existing && patch.status) {
        void sendWhatsAppNotificationApi(
          {
            eventType: 'request_status_changed',
            toPhone: existing.customerPhone,
            requestId: existing.requestId,
            serviceLabel: getServiceLabel(existing.serviceType),
            status: patch.status,
            partnerName: patch.assignedPartnerName ?? existing.assignedPartnerName,
            doctorName: patch.assignedDoctorName ?? existing.assignedDoctorName,
          },
          whatsappSessionToken
        );
      }
    },
    [currentUserUid, requests, users, whatsappSessionToken]
  );

  const handleAddRequestDocument = useCallback(
    async (
      requestId: string,
      payload: NewRequestDocumentInput
    ): Promise<{ ok: boolean; error?: string }> => {
      const serverRes = await addRequestDocumentApi(
        requestId,
        payload,
        whatsappSessionToken
      );
      if (!serverRes.ok || !serverRes.request) {
        return {
          ok: false,
          error:
            serverRes.error ||
            'Unable to attach this document to customer history.',
        };
      }
      const updatedReq = serverRes.request;
      setRequests((prev) =>
        prev.map((r) => (r.requestId === updatedReq.requestId ? updatedReq : r))
      );
      return { ok: true };
    },
    [whatsappSessionToken]
  );

  const handleCreateSettlement = useCallback(
    async (record: PaymentSettlementRecord) => {
      setSettlements((prev) => [record, ...prev]);

      const serverRes = await createSettlementApi(record, whatsappSessionToken);
      if (serverRes.ok && serverRes.settlement) {
        const saved = serverRes.settlement;
        setSettlements((prev) =>
          prev.map((s) => (s.settlementId === saved.settlementId ? saved : s))
        );
      }

      const fbUser = auth.currentUser;
      if (isVerifiedFirebaseUser(fbUser) && fbUser) {
        const adminCloud = isBootstrappedAdminUser(fbUser);
        const cloudUid = adminCloud ? record.submittedByUid : fbUser.uid;
        const safeRecord: PaymentSettlementRecord = adminCloud
          ? record
          : { ...record, status: 'pending_verification', adminNote: undefined, verifiedByName: undefined };
        try {
          await setDoc(
            doc(db, 'settlements', record.settlementId),
            buildFirestoreSettlementPayload(safeRecord, cloudUid)
          );
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.CREATE,
            `settlements/${record.settlementId}`
          );
        }
      }
    },
    [whatsappSessionToken]
  );

  const handleUpdateSettlementStatus = useCallback(
    async (
      settlementId: string,
      status: SettlementStatus,
      adminNote?: string,
      verifiedByName?: string
    ) => {
      const updatedAtMs = Date.now();
      const cleanNote = (adminNote || '').trim().slice(0, 300);
      const cleanVerifier = (verifiedByName || 'Vardaan Admin Desk')
        .trim()
        .slice(0, 100);

      setSettlements((prev) =>
        prev.map((s) =>
          s.settlementId === settlementId
            ? {
                ...s,
                status,
                adminNote: cleanNote || s.adminNote,
                verifiedByName: status === 'verified' ? cleanVerifier : s.verifiedByName,
                verifiedAtMs: status === 'verified' ? updatedAtMs : s.verifiedAtMs,
                updatedAtMs,
              }
            : s
        )
      );

      const serverRes = await updateSettlementStatusApi(
        settlementId,
        status,
        cleanNote,
        cleanVerifier,
        whatsappSessionToken
      );
      if (serverRes.ok && serverRes.settlement) {
        const saved = serverRes.settlement;
        setSettlements((prev) =>
          prev.map((s) => (s.settlementId === saved.settlementId ? saved : s))
        );
      }

      const fbUser = auth.currentUser;
      if (isBootstrappedAdminUser(fbUser)) {
        try {
          await updateDoc(doc(db, 'settlements', settlementId), {
            status,
            adminNote: cleanNote,
            verifiedByName: cleanVerifier,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Seeded local-only settlement may not exist in Firestore yet
        }
      }
    },
    [whatsappSessionToken]
  );

  const handleDeleteSettlement = useCallback(
    async (settlementId: string) => {
      setSettlements((prev) => prev.filter((s) => s.settlementId !== settlementId));

      await deleteSettlementApi(settlementId, whatsappSessionToken);

      const fbUser = auth.currentUser;
      if (isBootstrappedAdminUser(fbUser)) {
        try {
          await deleteDoc(doc(db, 'settlements', settlementId));
        } catch {
          // Seeded local-only settlement may not exist in Firestore yet
        }
      }
    },
    [whatsappSessionToken]
  );

  const currentUser =
    currentUserUid ? users.find((u) => u.uid === currentUserUid) || null : null;

  // Live notification badge count for Header, Mobile Bottom Nav & Home Quick Launch Bar
  const portalAlertCount = (() => {
    if (!currentUser) return 0;
    if (currentUser.role === 'admin') {
      const pendingApprovals = users.filter(
        (u) =>
          ['doctor', 'health_partner', 'delivery_partner'].includes(u.role) &&
          u.approvalStatus === 'pending'
      ).length;
      const openRequests = requests.filter(
        (r) => r.status !== 'completed' && r.status !== 'cancelled'
      ).length;
      return pendingApprovals + openRequests;
    }
    if (currentUser.role === 'customer') {
      return requests.filter(
        (r) =>
          isRequestVisibleToUser(r, currentUser) &&
          r.status !== 'completed' &&
          r.status !== 'cancelled'
      ).length;
    }
    if (currentUser.approvalStatus !== 'approved') return 0;
    return requests.filter(
      (r) =>
        isRequestVisibleToUser(r, currentUser) &&
        (isRequestOpenForBroadcast(r) ||
          (isRequestClaimedByUser(r, currentUser) &&
            r.status !== 'completed' &&
            r.status !== 'cancelled'))
    ).length;
  })();

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-slate-950">
      {mapsQuotaExceeded && (
        <div
          role="alert"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <VardaanHeader
        activeView={activeView}
        currentUser={currentUser}
        portalAlertCount={portalAlertCount}
        onNavigate={navigate}
      />

      <main className="flex-1">
        {activeView === 'home' && (
          <VardaanHome
            currentUser={currentUser}
            portalAlertCount={portalAlertCount}
            onBookService={handleBookService}
            onBookFromMapLocation={handleBookFromMapLocation}
            onOpenPortal={handleOpenPortal}
            onNavigate={navigate}
          />
        )}

        {activeView === 'book' && (
          <ServiceBookingView
            key={selectedService}
            initialService={selectedService}
            initialMapLocation={draftMapLocation}
            currentUser={currentUser}
            users={users}
            publicSummary={publicSummary}
            onCreateRequest={handleCreateRequest}
            onCreateSettlement={handleCreateSettlement}
            onGoToPortal={() => handleOpenPortal('customer')}
          />
        )}

        {activeView === 'portal' &&
          (currentUser ? (
            <RoleWorkspace
              currentUser={currentUser}
              users={users}
              requests={requests}
              settlements={settlements}
              nowMs={nowMs}
              sessionToken={whatsappSessionToken}
              onSignOut={handleSignOut}
              onBookNew={() => navigate('book')}
              onUpdatePartnerStatus={handleUpdatePartnerStatus}
              onAcceptRequest={(reqId) => handleAcceptRequest(reqId, currentUser)}
              onUpdateRequest={handleUpdateRequest}
              onAddRequestDocument={handleAddRequestDocument}
              onCreateSettlement={handleCreateSettlement}
              onUpdateSettlementStatus={handleUpdateSettlementStatus}
              onDeleteSettlement={handleDeleteSettlement}
              onRefreshState={() => syncFromServer()}
            />
          ) : (
            <OtpAuthPortal
              key={preferredRole}
              initialRole={preferredRole}
              users={users}
              firebaseEmail={firebaseUser?.email || null}
              onGoogleSync={handleGoogleSync}
              onLoginSuccess={handleLoginSuccess}
              onRegisterUser={handleRegisterUser}
            />
          ))}

        {activeView === 'contact' && (
          <VardaanContact onBookFromMapLocation={handleBookFromMapLocation} />
        )}
      </main>

      <VardaanFooter
        onNavigate={navigate}
        onOpenPrivacy={() => setPrivacyModalOpen(true)}
      />

      <MobileBottomNav
        activeView={activeView}
        currentUser={currentUser}
        portalAlertCount={portalAlertCount}
        onNavigate={navigate}
      />
      <OfflineIndicator />
      <PrivacyPolicyModal
        open={privacyModalOpen}
        onClose={() => {
          setPrivacyModalOpen(false);
          if (
            window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase() ===
            'privacy'
          ) {
            window.history.replaceState(null, '', '/');
          }
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GoogleMapsProvider>
        <VardaanHealthApp />
      </GoogleMapsProvider>
    </ErrorBoundary>
  );
}
