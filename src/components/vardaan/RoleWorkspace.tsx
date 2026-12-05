import { FormEvent, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  ApprovalStatus,
  PaymentSettlementRecord,
  RequestStatus,
  ServiceRequestRecord,
  SettlementStatus,
  VardaanUser,
} from '../../types/vardaan';
import { changePasswordApi } from '../../utils/authClient';
import {
  buildCustomerHistoryItems,
  NewRequestDocumentInput,
} from '../../utils/customerHistory';
import {
  canUserAcceptRequest,
  getDepartmentShortLabel,
  inferDoctorDepartment,
  isRequestClaimedByUser,
  isRequestOpenForBroadcast,
  isRequestVisibleToUser,
} from '../../utils/dispatchRouting';
import { evaluatePasswordStrength } from '../../utils/passwordStrength';
import {
  canPartnerAccessJobs,
  computeSlaRemaining,
  getServiceLabel,
  ROLE_LABELS,
  VARDAAN_BRAND,
} from '../../utils/vardaan';
import { AdminDashboard } from './AdminDashboard';
import { AttachDocumentForm } from './AttachDocumentForm';
import { CustomerHistoryPanel } from './CustomerHistoryPanel';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';
import { SettlementSubmitPanel } from './SettlementSubmitPanel';

interface RoleWorkspaceProps {
  currentUser: VardaanUser;
  users: VardaanUser[];
  requests: ServiceRequestRecord[];
  settlements: PaymentSettlementRecord[];
  nowMs: number;
  sessionToken: string | null;
  onSignOut: () => void;
  onBookNew: () => void;
  onUpdatePartnerStatus: (
    uid: string,
    status: ApprovalStatus,
    reason?: string
  ) => Promise<void>;
  onAcceptRequest: (
    requestId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateRequest: (
    requestId: string,
    patch: Partial<ServiceRequestRecord>
  ) => Promise<void>;
  onAddRequestDocument: (
    requestId: string,
    payload: NewRequestDocumentInput
  ) => Promise<{ ok: boolean; error?: string }>;
  onCreateSettlement: (record: PaymentSettlementRecord) => Promise<void>;
  onUpdateSettlementStatus: (
    settlementId: string,
    status: SettlementStatus,
    adminNote?: string,
    verifiedByName?: string
  ) => Promise<void>;
  onDeleteSettlement: (settlementId: string) => Promise<void>;
  onRefreshState?: () => Promise<void>;
}

export function RoleWorkspace({
  currentUser,
  users,
  requests,
  settlements,
  nowMs,
  sessionToken,
  onSignOut,
  onBookNew,
  onUpdatePartnerStatus,
  onAcceptRequest,
  onUpdateRequest,
  onAddRequestDocument,
  onCreateSettlement,
  onUpdateSettlementStatus,
  onDeleteSettlement,
  onRefreshState,
}: RoleWorkspaceProps) {
  const [showChangePwd, setShowChangePwd] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmNewPwd, setConfirmNewPwd] = useState('');
  const [revealNewPwd, setRevealNewPwd] = useState(false);
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdError, setPwdError] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState('');
  const [acceptFeedback, setAcceptFeedback] = useState<{
    type: 'ok' | 'err';
    message: string;
  } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [customerTab, setCustomerTab] = useState<'requests' | 'history' | 'payments'>(
    'requests'
  );
  const [healthServiceFilter, setHealthServiceFilter] = useState<
    'all' | 'home_treatment' | 'home_icu' | 'sample_collection'
  >('all');

  const handleManualSync = async () => {
    if (!onRefreshState) return;
    setSyncing(true);
    try {
      await onRefreshState();
    } finally {
      setSyncing(false);
    }
  };

  // Always read the latest user status from state so Admin approval or termination takes effect instantaneously!
  const liveUser =
    users.find((u) => u.uid === currentUser.uid) || currentUser;

  const isTerminated =
    liveUser.approvalStatus === 'terminated' ||
    liveUser.approvalStatus === 'rejected';
  const isPending = liveUser.approvalStatus === 'pending';

  // Strict broadcast + exclusive first-to-accept visibility filter:
  // Once ANY other partner/doctor accepts a request, neither the request nor its footprints appear here.
  const visibleRequests = requests.filter((req) =>
    isRequestVisibleToUser(req, liveUser)
  );

  const openBroadcastRequests =
    liveUser.role === 'customer' || liveUser.role === 'admin'
      ? []
      : visibleRequests
          .filter((req) => isRequestOpenForBroadcast(req))
          .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const displayedOpenBroadcastRequests =
    liveUser.role === 'health_partner' && healthServiceFilter !== 'all'
      ? openBroadcastRequests.filter((req) => req.serviceType === healthServiceFilter)
      : openBroadcastRequests;

  const myAcceptedRequests =
    liveUser.role === 'customer' || liveUser.role === 'admin'
      ? [...visibleRequests].sort((a, b) => b.createdAtMs - a.createdAtMs)
      : visibleRequests
          .filter((req) => isRequestClaimedByUser(req, liveUser))
          .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const customerHistoryCount =
    liveUser.role === 'customer'
      ? buildCustomerHistoryItems(visibleRequests, settlements).length
      : 0;
  const customerPaymentsCount =
    liveUser.role === 'customer'
      ? settlements.filter(
          (s) =>
            s.settlementType === 'customer_online_upi' &&
            (s.submittedByUid === liveUser.uid ||
              s.submittedByPhone === liveUser.phone ||
              visibleRequests.some((r) => r.requestId === s.requestId))
        ).length
      : 0;

  const nextStatusFor = (status: RequestStatus): RequestStatus | null => {
    if (status === 'requested' || status === 'assigned') return 'en_route';
    if (status === 'en_route') return 'in_progress';
    if (status === 'in_progress') return 'completed';
    return null;
  };

  const handleAcceptClick = async (requestId: string) => {
    setAcceptFeedback(null);
    const res = await onAcceptRequest(requestId);
    if (!res.ok) {
      setAcceptFeedback({
        type: 'err',
        message:
          res.error ||
          'This request was already accepted by another partner and is no longer available.',
      });
    } else {
      setAcceptFeedback({
        type: 'ok',
        message: `Request ${requestId} is now locked exclusively to you. It has been hidden from all other partners.`,
      });
    }
  };

  return (
    <section className="mx-auto max-w-[1160px] px-4 py-10 sm:px-6 lg:px-8">
      {/* Top Session Bar */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="text-[#0F766E]">{ROLE_LABELS[liveUser.role]} Workspace</span>
            {liveUser.role === 'doctor' && (
              <>
                <span aria-hidden="true">&middot;</span>
                <span className="text-slate-800">
                  Dept: {getDepartmentShortLabel(inferDoctorDepartment(liveUser))}
                </span>
              </>
            )}
            <span aria-hidden="true">&middot;</span>
            <span className="font-mono text-slate-600">+91 {liveUser.phone} (Active on Device)</span>
            {liveUser.registrationNumber && (
              <>
                <span aria-hidden="true">&middot;</span>
                <span className="font-mono text-slate-600">
                  Reg: {liveUser.registrationNumber}
                </span>
              </>
            )}
            {liveUser.drivingLicenseNumber && (
              <>
                <span aria-hidden="true">&middot;</span>
                <span className="font-mono text-slate-600">
                  DL: {liveUser.drivingLicenseNumber}
                </span>
              </>
            )}
          </div>
          <h1 className="mt-1 text-2xl font-bold text-slate-950 sm:text-3xl">
            {liveUser.fullName}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Signed in persistently on this device until you click Sign Out.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {onRefreshState && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleManualSync()}
              aria-label="Sync live requests and account status"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:border-[#0F766E] hover:text-[#0F766E] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                className={`h-4 w-4 text-[#0F766E] ${syncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{syncing ? 'Syncing...' : 'Refresh'}</span>
            </button>
          )}
          {liveUser.role === 'customer' && (
            <button
              type="button"
              onClick={onBookNew}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#115E59] cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New 1-Hr Request</span>
            </button>
          )}
          {sessionToken && (
            <button
              type="button"
              onClick={() => {
                setShowChangePwd((prev) => !prev);
                setPwdError('');
                setPwdSuccess('');
              }}
              aria-expanded={showChangePwd}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:border-[#0F766E] cursor-pointer"
            >
              <KeyRound className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
              <span>Change Password</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:border-slate-900 cursor-pointer"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Inline Change Strong Password Panel */}
      {showChangePwd && sessionToken && (
        <form
          onSubmit={async (e: FormEvent) => {
            e.preventDefault();
            setPwdError('');
            setPwdSuccess('');
            const strength = evaluatePasswordStrength(newPwd, liveUser.phone);
            if (!strength.isValid) {
              setPwdError(strength.errors[0] || 'New password is not strong enough.');
              return;
            }
            if (newPwd !== confirmNewPwd) {
              setPwdError('Confirm password does not match.');
              return;
            }
            setPwdBusy(true);
            try {
              const res = await changePasswordApi(currentPwd, newPwd, sessionToken);
              if (!res.ok) {
                setPwdError(res.error || 'Unable to update password.');
                return;
              }
              setCurrentPwd('');
              setNewPwd('');
              setConfirmNewPwd('');
              setPwdSuccess('Your strong password has been updated.');
            } catch {
              setPwdError('Could not reach the server. Please try again.');
            } finally {
              setPwdBusy(false);
            }
          }}
          noValidate
          className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-950">
              Update Account Strong Password
            </h2>
            <button
              type="button"
              onClick={() => setShowChangePwd(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="ws-current-pwd"
                className="block text-xs font-semibold text-slate-800"
              >
                Current Password *
              </label>
              <input
                id="ws-current-pwd"
                type="password"
                autoComplete="current-password"
                value={currentPwd}
                onChange={(e) => setCurrentPwd(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ws-new-pwd"
                className="block text-xs font-semibold text-slate-800"
              >
                New Strong Password *
              </label>
              <div className="relative mt-1.5">
                <input
                  id="ws-new-pwd"
                  type={revealNewPwd ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white pl-3.5 pr-10 text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setRevealNewPwd((p) => !p)}
                  aria-label={revealNewPwd ? 'Hide new password' : 'Show new password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  {revealNewPwd ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="ws-confirm-new-pwd"
                className="block text-xs font-semibold text-slate-800"
              >
                Confirm New Password *
              </label>
              <input
                id="ws-confirm-new-pwd"
                type="password"
                autoComplete="new-password"
                value={confirmNewPwd}
                onChange={(e) => setConfirmNewPwd(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          <PasswordStrengthMeter password={newPwd} phone={liveUser.phone} />

          {pwdError && (
            <p role="alert" className="mt-3 text-xs font-medium text-red-700">
              {pwdError}
            </p>
          )}
          {pwdSuccess && (
            <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{pwdSuccess}</span>
            </p>
          )}

          <div className="mt-4">
            <button
              type="submit"
              disabled={pwdBusy}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#0F766E] px-5 py-2 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>{pwdBusy ? 'Updating...' : 'Save Strong Password'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Termination Lockout Screen */}
      {isTerminated && (
        <div
          role="alert"
          className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-6 sm:p-8"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-red-700" aria-hidden="true" />
            <div>
              <h2 className="text-xl font-bold text-red-950">
                Account {liveUser.approvalStatus === 'terminated' ? 'Terminated' : 'Rejected'} by Admin
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-red-900">
                Your {ROLE_LABELS[liveUser.role]} access on Vardaan Health has been revoked
                by an administrator. You cannot view or accept live customer requests.
              </p>
              {liveUser.terminationReason && (
                <p className="mt-3 rounded-lg bg-white/80 px-4 py-2.5 text-sm font-medium text-red-900">
                  Admin Note: {liveUser.terminationReason}
                </p>
              )}
              <p className="mt-4 text-xs text-red-800">
                For compliance review, contact Vardaan Health Admin at{' '}
                <strong className="font-mono">{VARDAAN_BRAND.phoneDisplay}</strong> or{' '}
                <strong>{VARDAAN_BRAND.email}</strong>.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Pending Admin Approval Screen */}
      {isPending && (
        <div className="mt-8 rounded-2xl border border-amber-200 bg-amber-50/70 p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-700" aria-hidden="true" />
            <div className="flex-1">
              <h2 className="text-xl font-bold text-amber-950">
                Pending Admin Verification &amp; Approval
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-amber-900">
                Your {ROLE_LABELS[liveUser.role]} registration has been received. A Vardaan
                Health Administrator must verify your{' '}
                {liveUser.role === 'delivery_partner'
                  ? 'Driving License number and photo'
                  : 'Registration number and certificate photo'}{' '}
                before live 1-hour job requests are unlocked.
              </p>

              {liveUser.documentPhotoDataUrl && (
                <div className="mt-4">
                  <p className="text-xs font-semibold text-amber-900">
                    Submitted Credential ({liveUser.documentPhotoName})
                  </p>
                  <img
                    src={liveUser.documentPhotoDataUrl}
                    alt="Submitted partner verification document"
                    className="mt-2 max-h-44 rounded-xl border border-amber-200 bg-white object-contain"
                  />
                </div>
              )}

              {onRefreshState && (
                <div className="mt-5">
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={() => void handleManualSync()}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-amber-300 bg-white px-4 py-2 text-xs font-semibold text-amber-950 hover:border-amber-500 disabled:opacity-60 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{syncing ? 'Checking...' : 'Check Approval Status'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Admin Console */}
      {liveUser.role === 'admin' && !isTerminated && (
        <div className="mt-8">
          <AdminDashboard
            currentAdminName={liveUser.fullName}
            users={users}
            requests={requests}
            settlements={settlements}
            nowMs={nowMs}
            onUpdatePartnerStatus={onUpdatePartnerStatus}
            onAssignRequest={onUpdateRequest}
            onAddRequestDocument={onAddRequestDocument}
            onCreateSettlement={onCreateSettlement}
            onUpdateSettlementStatus={onUpdateSettlementStatus}
            onDeleteSettlement={onDeleteSettlement}
            onRefresh={onRefreshState}
          />
        </div>
      )}

      {/* Approved Customer / Doctor / Health Partner / Delivery Partner Operational View */}
      {liveUser.role !== 'admin' && canPartnerAccessJobs(liveUser) && (
        <div className="mt-8 space-y-6">
          {/* Customer Workspace Navigation Tabs: Live Requests | History (Reports, Rx & Bills) | UPI Payments */}
          {liveUser.role === 'customer' && (
            <div
              role="tablist"
              aria-label="Customer portal sections"
              className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={customerTab === 'requests'}
                onClick={() => setCustomerTab('requests')}
                className={`min-h-[44px] flex-1 rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer ${
                  customerTab === 'requests'
                    ? 'bg-[#0F766E] text-white'
                    : 'text-slate-600 hover:bg-white/80 hover:text-slate-950'
                }`}
              >
                Live Requests ({myAcceptedRequests.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={customerTab === 'history'}
                onClick={() => setCustomerTab('history')}
                className={`min-h-[44px] flex-1 rounded-lg px-3 py-2 text-xs font-semibold sm:px-4 sm:text-sm cursor-pointer ${
                  customerTab === 'history'
                    ? 'bg-[#0F766E] text-white'
                    : 'text-slate-600 hover:bg-white/80 hover:text-slate-950'
                }`}
              >
                <span className="sm:hidden">History ({customerHistoryCount})</span>
                <span className="hidden sm:inline">
                  History: Reports, Prescriptions &amp; Bills ({customerHistoryCount})
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={customerTab === 'payments'}
                onClick={() => setCustomerTab('payments')}
                className={`min-h-[44px] flex-1 rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer ${
                  customerTab === 'payments'
                    ? 'bg-[#0F766E] text-white'
                    : 'text-slate-600 hover:bg-white/80 hover:text-slate-950'
                }`}
              >
                UPI Payments ({customerPaymentsCount})
              </button>
            </div>
          )}

          {liveUser.role === 'customer' && customerTab === 'history' && (
            <CustomerHistoryPanel
              customer={liveUser}
              requests={visibleRequests}
              settlements={settlements}
              onBookNew={onBookNew}
            />
          )}

          {liveUser.role !== 'customer' && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-semibold text-emerald-900">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>
                Admin Verified &amp; Active {ROLE_LABELS[liveUser.role]}
                {liveUser.role === 'doctor'
                  ? ` (${getDepartmentShortLabel(inferDoctorDepartment(liveUser))})`
                  : ''}{' '}
                &middot; Open requests broadcast to all matching partners and lock exclusively to the first responder.
              </span>
            </div>
          )}

          {acceptFeedback && (
            <div
              role={acceptFeedback.type === 'err' ? 'alert' : 'status'}
              className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
                acceptFeedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              {acceptFeedback.message}
            </div>
          )}

          {/* SECTION 1 (Partners & Doctors): Open Broadcast Requests */}
          {liveUser.role !== 'customer' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Radio className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                  <h2 className="text-lg font-bold text-slate-950">
                    Open Broadcast Queue — Accept First ({openBroadcastRequests.length})
                  </h2>
                </div>
              </div>

              {liveUser.role === 'health_partner' && (
                <div
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="Filter clinical requests by service category"
                >
                  {(
                    [
                      ['all', `All Clinical (${openBroadcastRequests.length})`],
                      [
                        'home_treatment',
                        `Home Treatment (${openBroadcastRequests.filter((r) => r.serviceType === 'home_treatment').length})`,
                      ],
                      [
                        'home_icu',
                        `Home ICU Setup (${openBroadcastRequests.filter((r) => r.serviceType === 'home_icu').length})`,
                      ],
                      [
                        'sample_collection',
                        `Lab Sample Collection (${openBroadcastRequests.filter((r) => r.serviceType === 'sample_collection').length})`,
                      ],
                    ] as ['all' | 'home_treatment' | 'home_icu' | 'sample_collection', string][]
                  ).map(([svc, label]) => (
                    <button
                      key={svc}
                      type="button"
                      onClick={() => setHealthServiceFilter(svc)}
                      className={`min-h-[36px] rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                        healthServiceFilter === svc
                          ? 'border-[#0F766E] bg-[#0F766E] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {displayedOpenBroadcastRequests.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-600">
                  No unclaimed{' '}
                  {liveUser.role === 'doctor'
                    ? `${getDepartmentShortLabel(inferDoctorDepartment(liveUser))} consultation`
                    : liveUser.role === 'delivery_partner'
                      ? 'medicine delivery'
                      : healthServiceFilter === 'all'
                        ? 'home treatment / ICU / lab sample'
                        : getServiceLabel(healthServiceFilter).toLowerCase()}{' '}
                  requests right now. New customer requests will broadcast here instantly.
                </div>
              ) : (
                <div className="space-y-3">
                  {displayedOpenBroadcastRequests.map((req) => {
                    const sla = computeSlaRemaining(req.createdAtMs, nowMs, req.status, 60);
                    const eligibleToAccept = canUserAcceptRequest(req, liveUser);
                    return (
                      <article
                        key={req.requestId}
                        className="rounded-xl border border-teal-200 bg-teal-50/30 p-5"
                      >
                        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono font-bold text-slate-900">
                                {req.requestId}
                              </span>
                              <span aria-hidden="true">&middot;</span>
                              <span className="font-semibold text-[#0F766E]">
                                {getServiceLabel(req.serviceType)}
                              </span>
                              {req.doctorDepartment && (
                                <>
                                  <span aria-hidden="true">&middot;</span>
                                  <span className="font-semibold text-slate-800">
                                    {getDepartmentShortLabel(req.doctorDepartment)}
                                  </span>
                                </>
                              )}
                              <span aria-hidden="true">&middot;</span>
                              <span className="font-semibold text-amber-800">
                                OPEN BROADCAST
                              </span>
                              <span aria-hidden="true">&middot;</span>
                              <span
                                className={`font-mono font-semibold tabular-nums ${
                                  sla.state === 'breached'
                                    ? 'text-red-700'
                                    : sla.state === 'urgent'
                                      ? 'text-amber-700'
                                      : 'text-emerald-700'
                                }`}
                              >
                                {sla.formattedCountdown}
                              </span>
                            </div>

                            <h3 className="text-base font-bold text-slate-950">
                              {req.customerName} &middot; +91 {req.customerPhone}
                            </h3>
                            <p className="text-xs text-slate-600">
                              {req.address} &ndash; {req.pincode}
                            </p>
                            {req.notes && (
                              <p className="text-xs text-slate-700">Notes: {req.notes}</p>
                            )}
                            <p className="text-xs text-slate-500">
                              Payment:{' '}
                              <span className="font-semibold text-slate-700">
                                {req.paymentMethod === 'online_upi'
                                  ? 'Online UPI'
                                  : 'Cash on Delivery (COD)'}
                              </span>
                            </p>
                          </div>

                          {eligibleToAccept && (
                            <button
                              type="button"
                              onClick={() => void handleAcceptClick(req.requestId)}
                              aria-label={`Accept 1-hour request ${req.requestId}`}
                              className="min-h-[44px] shrink-0 rounded-lg bg-[#0F766E] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#115E59] cursor-pointer"
                            >
                              Accept 1-Hr Request
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SECTION 2: Customer's Requests OR Partner/Doctor's Exclusively Accepted Jobs */}
          {(liveUser.role !== 'customer' || customerTab === 'requests') && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-950">
                {liveUser.role === 'customer'
                  ? `Your 1-Hour Care Requests (${myAcceptedRequests.length})`
                  : `My Exclusively Accepted Requests (${myAcceptedRequests.length})`}
              </h2>
            </div>

            {myAcceptedRequests.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
                <Clock className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
                <p className="mt-3 text-base font-bold text-slate-900">
                  {liveUser.role === 'customer'
                    ? 'No active requests right now'
                    : 'No accepted requests yet'}
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {liveUser.role === 'customer'
                    ? 'Book medicine delivery, home treatment, specialist doctor consultation, Home ICU, or lab sample collection and track arrival within 60 minutes.'
                    : 'Accept an open broadcast request above to lock it exclusively to your queue and manage progress.'}
                </p>
                {liveUser.role === 'customer' && (
                  <button
                    type="button"
                    onClick={onBookNew}
                    className="mt-5 inline-flex min-h-[44px] items-center rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
                  >
                    Request 1-Hour Care
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {myAcceptedRequests.map((req) => {
                  const sla = computeSlaRemaining(req.createdAtMs, nowMs, req.status, 60);
                  const nextStatus = nextStatusFor(req.status);
                  const isPartner = liveUser.role !== 'customer';

                  return (
                    <article
                      key={req.requestId}
                      className="rounded-xl border border-slate-200 bg-white p-5"
                    >
                      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-slate-900">
                              {req.requestId}
                            </span>
                            <span aria-hidden="true">&middot;</span>
                            <span className="font-semibold text-[#0F766E]">
                              {getServiceLabel(req.serviceType)}
                            </span>
                            {req.doctorDepartment && (
                              <>
                                <span aria-hidden="true">&middot;</span>
                                <span className="font-semibold text-slate-800">
                                  {getDepartmentShortLabel(req.doctorDepartment)}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">&middot;</span>
                            <span className="font-semibold uppercase text-slate-700">
                              {req.status.replace('_', ' ')}
                            </span>
                            <span aria-hidden="true">&middot;</span>
                            <span
                              className={`font-mono font-semibold tabular-nums ${
                                sla.state === 'breached'
                                  ? 'text-red-700'
                                  : sla.state === 'urgent'
                                    ? 'text-amber-700'
                                    : sla.state === 'completed'
                                      ? 'text-slate-500'
                                      : 'text-emerald-700'
                              }`}
                            >
                              {sla.formattedCountdown}
                            </span>
                          </div>

                          <h3 className="text-base font-bold text-slate-950">
                            {req.customerName} &middot; +91 {req.customerPhone}
                          </h3>
                          <p className="text-xs text-slate-600">
                            {req.address} &ndash; {req.pincode}
                          </p>
                          {req.notes && (
                            <p className="text-xs text-slate-700">Notes: {req.notes}</p>
                          )}
                          <p className="text-xs text-slate-500">
                            {req.assignedPartnerName
                              ? `Partner: ${req.assignedPartnerName}`
                              : req.assignedDoctorName
                                ? `Doctor: ${req.assignedDoctorName}`
                                : 'Broadcasted — awaiting first specialist acceptance'}
                            {req.assignedPartnerName && req.assignedDoctorName
                              ? ` · Doctor: ${req.assignedDoctorName}`
                              : ''}
                            {' · Payment: '}
                            <span className="font-semibold text-slate-700">
                              {req.paymentMethod === 'online_upi'
                                ? 'Online UPI'
                                : 'Cash on Delivery (COD)'}
                            </span>
                          </p>
                          {isPartner && (
                            <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
                              <Lock className="h-3 w-3" aria-hidden="true" />
                              <span>
                                Exclusively locked to you — hidden from all other partners
                              </span>
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {liveUser.role === 'customer' && req.status === 'requested' && (
                            <button
                              type="button"
                              onClick={() =>
                                void onUpdateRequest(req.requestId, { status: 'cancelled' })
                              }
                              className="min-h-[42px] rounded-lg border border-red-200 px-3.5 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              Cancel Request
                            </button>
                          )}

                          {isPartner && nextStatus && isRequestClaimedByUser(req, liveUser) && (
                            <button
                              type="button"
                              onClick={() =>
                                void onUpdateRequest(req.requestId, {
                                  status: nextStatus,
                                })
                              }
                              className="min-h-[42px] rounded-lg bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                            >
                              Mark {nextStatus.replace('_', ' ')}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Request Activity Footprints (visible only to Customer, Accepting Partner, and Admin) */}
                      {Array.isArray(req.activityLog) && req.activityLog.length > 0 && (
                        <div className="mt-4 border-t border-slate-100 pt-3">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Process Footprints ({req.activityLog.length})
                          </p>
                          <ol className="mt-1.5 space-y-1 text-xs text-slate-600">
                            {req.activityLog.map((step, idx) => (
                              <li
                                key={`${req.requestId}-fp-${idx}`}
                                className="flex flex-wrap items-baseline gap-x-2"
                              >
                                <span className="font-mono text-[11px] text-slate-400">
                                  {new Date(step.timestampMs).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                                <span className="font-semibold text-slate-800">
                                  {step.status.replace('_', ' ').toUpperCase()}
                                </span>
                                <span>
                                  {step.note || `${step.actorName} (${ROLE_LABELS[step.actorRole]})`}
                                </span>
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}
                      {/* Customer shortcut when reports, prescriptions, or bills exist on this request */}
                      {liveUser.role === 'customer' &&
                        ((Array.isArray(req.documents) && req.documents.length > 0) ||
                          Boolean(req.prescriptionPhotoDataUrl)) && (
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-100 bg-teal-50/50 px-3.5 py-2.5 text-xs">
                            <span className="font-semibold text-teal-950">
                              {(Array.isArray(req.documents) ? req.documents.length : 0) +
                                (req.prescriptionPhotoDataUrl ? 1 : 0)}{' '}
                              medical record(s) / bill(s) saved for this booking
                            </span>
                            <button
                              type="button"
                              onClick={() => setCustomerTab('history')}
                              className="font-semibold text-[#0F766E] hover:underline cursor-pointer"
                            >
                              Open in History &rarr;
                            </button>
                          </div>
                        )}

                      {/* Partner / Doctor Document Upload to Customer History */}
                      {isPartner && isRequestClaimedByUser(req, liveUser) && (
                        <AttachDocumentForm
                          request={req}
                          actorRole={liveUser.role}
                          onAttachDocument={onAddRequestDocument}
                        />
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
          )}

          {/* Customer Online UPI QR Payment OR Health/Delivery Partner COD Settlement QR */}
          {liveUser.role === 'customer' && customerTab === 'payments' && (
            <SettlementSubmitPanel
              mode="customer"
              currentUser={liveUser}
              relatedRequests={visibleRequests}
              settlements={settlements}
              onCreateSettlement={onCreateSettlement}
            />
          )}

          {(liveUser.role === 'health_partner' ||
            liveUser.role === 'delivery_partner') && (
            <SettlementSubmitPanel
              mode="partner_cod"
              currentUser={liveUser}
              relatedRequests={visibleRequests}
              settlements={settlements}
              onCreateSettlement={onCreateSettlement}
            />
          )}
        </div>
      )}
    </section>
  );
}
