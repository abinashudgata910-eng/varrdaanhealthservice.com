import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, User } from 'firebase/auth';
import {
  collection,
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
import { OtpAuthPortal } from './components/vardaan/OtpAuthPortal';
import { RoleWorkspace } from './components/vardaan/RoleWorkspace';
import { ServiceBookingView } from './components/vardaan/ServiceBookingView';
import { VardaanContact } from './components/vardaan/VardaanContact';
import { VardaanFooter } from './components/vardaan/VardaanFooter';
import { VardaanHeader } from './components/vardaan/VardaanHeader';
import { VardaanHome } from './components/vardaan/VardaanHome';
import { SEED_SERVICE_REQUESTS, SEED_USERS } from './data/vardaanSeed';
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
  ServiceRequestRecord,
  ServiceType,
  UserRole,
  VardaanUser,
} from './types/vardaan';

const USERS_STORAGE_KEY = 'vardaan_users_v1';
const REQUESTS_STORAGE_KEY = 'vardaan_requests_v1';
const BOOTSTRAPPED_ADMIN_EMAILS = new Set([
  'abinashudgata910@gmail.com',
  'vardaanhealthcare4@gmail.com',
]);

function isBootstrappedAdminUser(user: User | null): boolean {
  return Boolean(
    user?.emailVerified &&
      user.email &&
      BOOTSTRAPPED_ADMIN_EMAILS.has(user.email.toLowerCase())
  );
}

function parseViewFromHash(): AppView {
  const clean = window.location.hash.replace(/^#/, '').trim();
  if (clean === 'book' || clean === 'portal' || clean === 'contact') {
    return clean;
  }
  return 'home';
}

function loadStoredUsers(): VardaanUser[] {
  try {
    const raw = window.localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) return SEED_USERS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as VardaanUser[];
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

  if (record.prescriptionPhotoDataUrl) {
    payload.prescriptionPhotoDataUrl = record.prescriptionPhotoDataUrl.slice(0, 180000);
  }
  return payload;
}

function VardaanHealthApp() {
  const [activeView, setActiveView] = useState<AppView>(() => parseViewFromHash());
  const [selectedService, setSelectedService] =
    useState<ServiceType>('medicine_delivery');
  const [preferredRole, setPreferredRole] = useState<UserRole>('customer');

  const [users, setUsers] = useState<VardaanUser[]>(() => loadStoredUsers());
  const [requests, setRequests] = useState<ServiceRequestRecord[]>(() =>
    loadStoredRequests()
  );
  const [currentUserUid, setCurrentUserUid] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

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

  // Hash navigation listener
  useEffect(() => {
    const onHashChange = () => setActiveView(parseViewFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Firebase Auth state observer
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
    });
    return () => unsubscribe();
  }, []);

  // Cloud Firestore real-time subscriptions (only when Firebase Auth user is verified)
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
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
    }

    return () => {
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [firebaseUser]);

  const navigate = useCallback((view: AppView) => {
    setActiveView(view);
    const targetHash = `#${view}`;
    if (window.location.hash !== targetHash) {
      window.history.pushState(null, '', targetHash);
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

  const handleRegisterUser = useCallback(
    async (newUser: VardaanUser) => {
      setUsers((prev) => {
        const filtered = prev.filter((u) => u.uid !== newUser.uid);
        return [newUser, ...filtered];
      });

      const fbUser = auth.currentUser;
      if (fbUser?.emailVerified) {
        const adminCloud = isBootstrappedAdminUser(fbUser);
        const targetUid = adminCloud ? newUser.uid : fbUser.uid;
        if (adminCloud || newUser.role !== 'admin') {
          try {
            await setDoc(
              doc(db, 'users', targetUid),
              buildFirestoreUserPayload(newUser, targetUid)
            );
          } catch (error) {
            handleFirestoreError(error, OperationType.CREATE, `users/${targetUid}`);
          }
        }
      }
    },
    []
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
            )
          );
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
        }
      }
    },
    [users]
  );

  const handleCreateRequest = useCallback(async (record: ServiceRequestRecord) => {
    setRequests((prev) => [record, ...prev]);

    const fbUser = auth.currentUser;
    if (fbUser?.emailVerified) {
      try {
        await setDoc(
          doc(db, 'serviceRequests', record.requestId),
          buildFirestoreRequestPayload(record, fbUser.uid)
        );
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.CREATE,
          `serviceRequests/${record.requestId}`
        );
      }
    }
  }, []);

  const handleUpdateRequest = useCallback(
    async (requestId: string, patch: Partial<ServiceRequestRecord>) => {
      const updatedAtMs = Date.now();
      setRequests((prev) =>
        prev.map((r) =>
          r.requestId === requestId ? { ...r, ...patch, updatedAtMs } : r
        )
      );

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
    },
    []
  );

  const currentUser =
    currentUserUid ? users.find((u) => u.uid === currentUserUid) || null : null;

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-slate-950">
      <VardaanHeader
        activeView={activeView}
        currentUser={currentUser}
        onNavigate={navigate}
      />

      <main className="flex-1">
        {activeView === 'home' && (
          <VardaanHome
            onBookService={handleBookService}
            onOpenPortal={handleOpenPortal}
            onNavigate={navigate}
          />
        )}

        {activeView === 'book' && (
          <ServiceBookingView
            key={selectedService}
            initialService={selectedService}
            currentUser={currentUser}
            onCreateRequest={handleCreateRequest}
            onGoToPortal={() => handleOpenPortal('customer')}
          />
        )}

        {activeView === 'portal' &&
          (currentUser ? (
            <RoleWorkspace
              currentUser={currentUser}
              users={users}
              requests={requests}
              nowMs={nowMs}
              onSignOut={() => setCurrentUserUid(null)}
              onBookNew={() => navigate('book')}
              onUpdatePartnerStatus={handleUpdatePartnerStatus}
              onUpdateRequest={handleUpdateRequest}
            />
          ) : (
            <OtpAuthPortal
              key={preferredRole}
              initialRole={preferredRole}
              users={users}
              firebaseEmail={firebaseUser?.email || null}
              onGoogleSync={handleGoogleSync}
              onLoginSuccess={(user) => {
                setCurrentUserUid(user.uid);
                window.scrollTo(0, 0);
              }}
              onRegisterUser={handleRegisterUser}
            />
          ))}

        {activeView === 'contact' && <VardaanContact />}
      </main>

      <VardaanFooter onNavigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <VardaanHealthApp />
    </ErrorBoundary>
  );
}
