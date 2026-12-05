import { useState } from 'react';
import { Ban, Check, Eye, Lock, Radio, RefreshCw, RotateCcw, X } from 'lucide-react';
import {
  ApprovalStatus,
  PaymentSettlementRecord,
  RequestStatus,
  ServiceRequestRecord,
  ServiceType,
  SettlementStatus,
  UserRole,
  VardaanUser,
} from '../../types/vardaan';
import {
  getDepartmentLabel,
  getDepartmentShortLabel,
  getEligibleBroadcastRecipients,
  inferDoctorDepartment,
  isRequestClaimed,
} from '../../utils/dispatchRouting';
import { computeSettlementStats, formatInr } from '../../utils/settlements';
import {
  computeSlaRemaining,
  getServiceLabel,
  ROLE_LABELS,
} from '../../utils/vardaan';
import { NewRequestDocumentInput } from '../../utils/customerHistory';
import { AdminSettlementsTab } from './AdminSettlementsTab';
import { AttachDocumentForm } from './AttachDocumentForm';

interface AdminDashboardProps {
  currentAdminName: string;
  users: VardaanUser[];
  requests: ServiceRequestRecord[];
  settlements: PaymentSettlementRecord[];
  nowMs: number;
  onUpdatePartnerStatus: (
    uid: string,
    status: ApprovalStatus,
    reason?: string
  ) => Promise<void>;
  onAssignRequest: (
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
  onRefresh?: () => Promise<void>;
}

type AdminTab = 'partners' | 'dispatch' | 'settlements';

export function AdminDashboard({
  currentAdminName,
  users,
  requests,
  settlements,
  nowMs,
  onUpdatePartnerStatus,
  onAssignRequest,
  onAddRequestDocument,
  onCreateSettlement,
  onUpdateSettlementStatus,
  onDeleteSettlement,
  onRefresh,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('partners');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ApprovalStatus>('all');
  const [serviceFilter, setServiceFilter] = useState<'all' | ServiceType>('all');
  const [previewDocUser, setPreviewDocUser] = useState<VardaanUser | null>(null);
  const [terminatingUid, setTerminatingUid] = useState<string | null>(null);
  const [terminationReason, setTerminationReason] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const partnerUsers = users.filter((u) =>
    ['doctor', 'health_partner', 'delivery_partner'].includes(u.role)
  );

  const pendingCount = partnerUsers.filter((u) => u.approvalStatus === 'pending').length;
  const approvedCount = partnerUsers.filter((u) => u.approvalStatus === 'approved').length;
  const terminatedCount = partnerUsers.filter((u) => u.approvalStatus === 'terminated').length;
  const activeRequestsCount = requests.filter(
    (r) => r.status !== 'completed' && r.status !== 'cancelled'
  ).length;
  const settlementStats = computeSettlementStats(settlements);

  const filteredPartners = partnerUsers
    .filter((u) => {
      const matchRole = roleFilter === 'all' || u.role === roleFilter;
      const matchStatus = statusFilter === 'all' || u.approvalStatus === statusFilter;
      return matchRole && matchStatus;
    })
    .sort((a, b) => {
      const aPending = a.approvalStatus === 'pending' ? 0 : 1;
      const bPending = b.approvalStatus === 'pending' ? 0 : 1;
      if (aPending !== bPending) return aPending - bPending;
      return b.createdAtMs - a.createdAtMs;
    });

  const approvedFieldPartners = partnerUsers.filter(
    (u) =>
      u.approvalStatus === 'approved' &&
      (u.role === 'health_partner' || u.role === 'delivery_partner')
  );
  const approvedDoctors = partnerUsers.filter(
    (u) => u.approvalStatus === 'approved' && u.role === 'doctor'
  );

  const confirmTermination = async (uid: string) => {
    await onUpdatePartnerStatus(
      uid,
      'terminated',
      terminationReason.trim() || 'Access revoked by Vardaan Health Admin.'
    );
    setTerminatingUid(null);
    setTerminationReason('');
  };

  const sortedRequests = [...requests].sort((a, b) => b.createdAtMs - a.createdAtMs);
  const filteredRequests =
    serviceFilter === 'all'
      ? sortedRequests
      : sortedRequests.filter((r) => r.serviceType === serviceFilter);

  const countByService = (type: ServiceType) =>
    requests.filter((r) => r.serviceType === type).length;

  const handleManualRefresh = async () => {
    if (!onRefresh) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* KPI Summary Strip — every card navigates directly to its live queue */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <button
          type="button"
          onClick={() => {
            setActiveTab('partners');
            setRoleFilter('all');
            setStatusFilter('pending');
          }}
          className={`rounded-xl border bg-white p-5 text-left transition-colors cursor-pointer ${
            activeTab === 'partners' && statusFilter === 'pending'
              ? 'border-amber-500 ring-1 ring-amber-400'
              : 'border-amber-200 hover:border-amber-400'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Pending Approvals</p>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
            {pendingCount}
          </p>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('partners');
            setRoleFilter('all');
            setStatusFilter('approved');
          }}
          className={`rounded-xl border bg-white p-5 text-left transition-colors cursor-pointer ${
            activeTab === 'partners' && statusFilter === 'approved'
              ? 'border-emerald-600 ring-1 ring-emerald-500'
              : 'border-slate-200 hover:border-emerald-400'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Approved Roster</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {approvedCount}
          </p>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('partners');
            setRoleFilter('all');
            setStatusFilter('terminated');
          }}
          className={`rounded-xl border bg-white p-5 text-left transition-colors cursor-pointer ${
            activeTab === 'partners' && statusFilter === 'terminated'
              ? 'border-red-500 ring-1 ring-red-400'
              : 'border-slate-200 hover:border-red-400'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Terminated Accounts</p>
          <p className="mt-1 font-mono text-2xl font-bold text-red-700 tabular-nums">
            {terminatedCount}
          </p>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('dispatch');
            setServiceFilter('all');
          }}
          className={`rounded-xl border bg-white p-5 text-left transition-colors cursor-pointer ${
            activeTab === 'dispatch'
              ? 'border-[#0F766E] ring-1 ring-[#0F766E]'
              : 'border-slate-200 hover:border-[#0F766E]'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Live 1-Hr Requests</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#0F766E] tabular-nums">
            {activeRequestsCount}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('settlements')}
          className={`col-span-2 rounded-xl border bg-white p-5 text-left transition-colors md:col-span-1 cursor-pointer ${
            activeTab === 'settlements'
              ? 'border-[#0F766E] ring-1 ring-[#0F766E]'
              : 'border-slate-200 hover:border-[#0F766E]'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Pending COD / UPI</p>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
            {settlementStats.pendingCount}
          </p>
          <p className="mt-0.5 font-mono text-[11px] font-semibold text-emerald-700 tabular-nums">
            Verified: {formatInr(settlementStats.verifiedAmountInr)}
          </p>
        </button>
      </div>

      {/* Admin Workspace Tabs */}
      <div
        role="tablist"
        aria-label="Admin command sections"
        className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'partners'}
          onClick={() => setActiveTab('partners')}
          className={`min-h-[44px] flex-1 rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer ${
            activeTab === 'partners'
              ? 'bg-[#0F766E] text-white'
              : 'text-slate-600 hover:bg-white/80 hover:text-slate-950'
          }`}
        >
          Partner Approvals &amp; Termination ({partnerUsers.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'dispatch'}
          onClick={() => setActiveTab('dispatch')}
          className={`min-h-[44px] flex-1 rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer ${
            activeTab === 'dispatch'
              ? 'bg-[#0F766E] text-white'
              : 'text-slate-600 hover:bg-white/80 hover:text-slate-950'
          }`}
        >
          1-Hour SLA Dispatch Board ({requests.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'settlements'}
          onClick={() => setActiveTab('settlements')}
          className={`min-h-[44px] flex-1 rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer ${
            activeTab === 'settlements'
              ? 'bg-[#0F766E] text-white'
              : 'text-slate-600 hover:bg-white/80 hover:text-slate-950'
          }`}
        >
          Payments &amp; COD Settlements ({settlements.length})
        </button>
      </div>

      {/* TAB 1: Partner Approvals & Instant Termination */}
      {activeTab === 'partners' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', 'All Roles'],
                  ['doctor', 'Doctors'],
                  ['health_partner', 'Health Partners'],
                  ['delivery_partner', 'Delivery Partners'],
                ] as ['all' | UserRole, string][]
              ).map(([r, label]) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                    roleFilter === r
                      ? 'border-slate-950 bg-slate-950 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', 'All Status'],
                  ['pending', `Pending (${pendingCount})`],
                  ['approved', 'Approved'],
                  ['terminated', 'Terminated'],
                ] as ['all' | ApprovalStatus, string][]
              ).map(([s, label]) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                    statusFilter === s
                      ? 'border-[#0F766E] bg-teal-50 text-[#0F766E]'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                  }`}
                >
                  {label}
                </button>
              ))}
              {onRefresh && (
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={async () => {
                    setRefreshing(true);
                    try {
                      await onRefresh();
                    } finally {
                      setRefreshing(false);
                    }
                  }}
                  aria-label="Refresh approval queue"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-[#0F766E] hover:text-[#0F766E] disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{refreshing ? 'Syncing...' : 'Refresh Queue'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-4">
            {filteredPartners.map((partner) => {
              const credentialLabel =
                partner.role === 'delivery_partner'
                  ? `DL: ${partner.drivingLicenseNumber || 'Missing'}`
                  : `Reg No: ${partner.registrationNumber || 'Missing'}`;

              return (
                <article
                  key={partner.uid}
                  className="rounded-xl border border-slate-200 bg-white p-5"
                >
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-slate-900">
                          {ROLE_LABELS[partner.role]}
                        </span>
                        <span aria-hidden="true">&middot;</span>
                        <span className="font-mono text-slate-600">{credentialLabel}</span>
                        <span aria-hidden="true">&middot;</span>
                        <span
                          className={`font-semibold uppercase ${
                            partner.approvalStatus === 'approved'
                              ? 'text-emerald-700'
                              : partner.approvalStatus === 'pending'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }`}
                        >
                          {partner.approvalStatus}
                        </span>
                      </div>

                      <h3 className="text-lg font-bold text-slate-950">
                        {partner.fullName}
                      </h3>
                      <p className="text-xs text-slate-600">
                        Mobile: +91 {partner.phone}
                        {partner.role === 'doctor'
                          ? ` · Dept: ${getDepartmentShortLabel(inferDoctorDepartment(partner))}`
                          : ''}
                        {partner.specialization ? ` · ${partner.specialization}` : ''}
                      </p>
                      {partner.terminationReason &&
                        partner.approvalStatus === 'terminated' && (
                          <p className="text-xs font-medium text-red-700">
                            Termination Note: {partner.terminationReason}
                          </p>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {partner.documentPhotoDataUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewDocUser(partner)}
                          aria-label={`Inspect document photo for ${partner.fullName}`}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:border-slate-900 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {partner.role === 'delivery_partner'
                              ? 'View License Photo'
                              : 'View Certificate'}
                          </span>
                        </button>
                      )}

                      {partner.approvalStatus === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onUpdatePartnerStatus(partner.uid, 'approved')}
                            aria-label={`Approve ${partner.fullName}`}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdatePartnerStatus(
                                partner.uid,
                                'rejected',
                                'Credentials could not be verified.'
                              )
                            }
                            aria-label={`Reject ${partner.fullName}`}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Reject</span>
                          </button>
                        </>
                      )}

                      {partner.approvalStatus === 'approved' && (
                        <button
                          type="button"
                          onClick={() => {
                            setTerminatingUid(partner.uid);
                            setTerminationReason('');
                          }}
                          aria-label={`Terminate ${partner.fullName}`}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 cursor-pointer"
                        >
                          <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Terminate Access</span>
                        </button>
                      )}

                      {(partner.approvalStatus === 'terminated' ||
                        partner.approvalStatus === 'rejected') && (
                        <button
                          type="button"
                          onClick={() => onUpdatePartnerStatus(partner.uid, 'approved', '')}
                          aria-label={`Reinstate ${partner.fullName}`}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reinstate</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Inline Termination Confirmation Bar */}
                  {terminatingUid === partner.uid && (
                    <div className="mt-4 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50/70 p-4 sm:flex-row sm:items-center">
                      <div className="flex-1">
                        <label
                          htmlFor={`term-reason-${partner.uid}`}
                          className="block text-xs font-semibold text-red-900"
                        >
                          Termination Reason (immediately revokes portal &amp; job access)
                        </label>
                        <input
                          id={`term-reason-${partner.uid}`}
                          type="text"
                          value={terminationReason}
                          onChange={(e) => setTerminationReason(e.target.value)}
                          placeholder="e.g., Compliance violation / expired license / SLA breach"
                          className="mt-1 min-h-[40px] w-full rounded-lg border border-red-200 bg-white px-3 text-xs text-slate-900"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => confirmTermination(partner.uid)}
                          className="min-h-[40px] rounded-lg bg-red-700 px-4 text-xs font-semibold text-white hover:bg-red-800 cursor-pointer"
                        >
                          Confirm Termination
                        </button>
                        <button
                          type="button"
                          onClick={() => setTerminatingUid(null)}
                          className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: 1-Hour SLA Dispatch Board */}
      {activeTab === 'dispatch' && (
        <div className="space-y-4">
          {/* Service-Type Filters + Refresh */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter dispatch by service type">
              {(
                [
                  ['all', `All Services (${requests.length})`],
                  ['home_treatment', `Home Treatment (${countByService('home_treatment')})`],
                  ['medicine_delivery', `Medicine Delivery (${countByService('medicine_delivery')})`],
                  ['doctor_consultation', `Doctor Consultation (${countByService('doctor_consultation')})`],
                  ['home_icu', `Home ICU Setup (${countByService('home_icu')})`],
                  ['sample_collection', `Lab Sample Collection (${countByService('sample_collection')})`],
                ] as ['all' | ServiceType, string][]
              ).map(([svc, label]) => (
                <button
                  key={svc}
                  type="button"
                  onClick={() => setServiceFilter(svc)}
                  className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                    serviceFilter === svc
                      ? 'border-[#0F766E] bg-[#0F766E] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {onRefresh && (
              <button
                type="button"
                disabled={refreshing}
                onClick={() => void handleManualRefresh()}
                aria-label="Refresh dispatch requests"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-[#0F766E] hover:text-[#0F766E] disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{refreshing ? 'Syncing...' : 'Refresh Requests'}</span>
              </button>
            )}
          </div>

          {filteredRequests.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
              No {serviceFilter === 'all' ? '' : `${getServiceLabel(serviceFilter)} `}requests found yet.
            </div>
          )}

          {filteredRequests.map((req) => {
            const sla = computeSlaRemaining(req.createdAtMs, nowMs, req.status, 60);
            const claimed = isRequestClaimed(req);
            const eligibleBroadcastCount = getEligibleBroadcastRecipients(req, users).length;
            const acceptedLabel =
              req.acceptedByName ||
              req.assignedDoctorName ||
              req.assignedPartnerName ||
              '';

            return (
              <article
                key={req.requestId}
                className="rounded-xl border border-slate-200 bg-white p-5"
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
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
                            {getDepartmentLabel(req.doctorDepartment)}
                          </span>
                        </>
                      )}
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
                        1-Hr SLA: {sla.formattedCountdown}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-slate-950">
                      {req.customerName} (+91 {req.customerPhone})
                    </h3>
                    <p className="text-xs text-slate-600">
                      {req.address} &ndash; {req.pincode}
                    </p>
                    {req.notes && (
                      <p className="text-xs text-slate-700">Notes: {req.notes}</p>
                    )}

                    {/* Broadcast / Exclusive Acceptance Audit Line */}
                    {claimed ? (
                      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          Locked exclusively to {acceptedLabel}
                          {req.acceptedByRole ? ` (${ROLE_LABELS[req.acceptedByRole]})` : ''}
                          {req.acceptedAtMs
                            ? ` at ${new Date(req.acceptedAtMs).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}`
                            : ''}{' '}
                          &mdash; hidden from all other partners; Admin sees all footprints.
                        </span>
                      </p>
                    ) : (
                      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                        <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          Open Broadcast &mdash; visible to {eligibleBroadcastCount} approved{' '}
                          {req.serviceType === 'medicine_delivery'
                            ? 'Delivery Partner(s)'
                            : req.serviceType === 'doctor_consultation'
                              ? `${getDepartmentShortLabel(req.doctorDepartment)} Doctor(s)`
                              : 'Health Partner(s)'}
                        </span>
                      </p>
                    )}
                  </div>

                  {/* Assignment Controls (Only Approved Partners & Doctors) */}
                  <div className="grid gap-2.5 sm:grid-cols-3 lg:w-[540px]">
                    <div>
                      <label
                        htmlFor={`assign-partner-${req.requestId}`}
                        className="block text-[11px] font-semibold text-slate-500"
                      >
                        Health / Delivery Partner
                      </label>
                      <select
                        id={`assign-partner-${req.requestId}`}
                        value={req.assignedPartnerId}
                        onChange={(e) => {
                          const chosen = approvedFieldPartners.find(
                            (p) => p.uid === e.target.value
                          );
                          void onAssignRequest(req.requestId, {
                            assignedPartnerId: chosen?.uid || '',
                            assignedPartnerName: chosen?.fullName || '',
                            assignedPartnerRole: chosen?.role || '',
                            acceptedByUid: chosen?.uid || '',
                            acceptedByName: chosen?.fullName || '',
                            acceptedByRole: chosen?.role || undefined,
                            acceptedAtMs: chosen ? Date.now() : undefined,
                            status:
                              chosen && req.status === 'requested'
                                ? 'assigned'
                                : req.status,
                          });
                        }}
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900"
                      >
                        <option value="">Unassigned</option>
                        {approvedFieldPartners.map((p) => (
                          <option key={p.uid} value={p.uid}>
                            {p.fullName} ({ROLE_LABELS[p.role]})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`assign-doc-${req.requestId}`}
                        className="block text-[11px] font-semibold text-slate-500"
                      >
                        Assigned Doctor
                      </label>
                      <select
                        id={`assign-doc-${req.requestId}`}
                        value={req.assignedDoctorId}
                        onChange={(e) => {
                          const chosen = approvedDoctors.find(
                            (d) => d.uid === e.target.value
                          );
                          void onAssignRequest(req.requestId, {
                            assignedDoctorId: chosen?.uid || '',
                            assignedDoctorName: chosen?.fullName || '',
                            ...(req.serviceType === 'doctor_consultation'
                              ? {
                                  acceptedByUid: chosen?.uid || '',
                                  acceptedByName: chosen?.fullName || '',
                                  acceptedByRole: chosen ? ('doctor' as const) : undefined,
                                  acceptedAtMs: chosen ? Date.now() : undefined,
                                }
                              : {}),
                            status:
                              chosen && req.status === 'requested'
                                ? 'assigned'
                                : req.status,
                          });
                        }}
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900"
                      >
                        <option value="">Optional / None</option>
                        {approvedDoctors.map((d) => (
                          <option key={d.uid} value={d.uid}>
                            {d.fullName} ({getDepartmentShortLabel(inferDoctorDepartment(d))})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`status-${req.requestId}`}
                        className="block text-[11px] font-semibold text-slate-500"
                      >
                        Dispatch Status
                      </label>
                      <select
                        id={`status-${req.requestId}`}
                        value={req.status}
                        onChange={(e) =>
                          void onAssignRequest(req.requestId, {
                            status: e.target.value as RequestStatus,
                          })
                        }
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900"
                      >
                        <option value="requested">Requested</option>
                        <option value="assigned">Assigned</option>
                        <option value="en_route">En Route</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Admin Complete Process Audit Trail (All Footprints) */}
                {Array.isArray(req.activityLog) && req.activityLog.length > 0 && (
                  <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50/80 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Admin Full Process Footprints ({req.activityLog.length})
                    </p>
                    <ol className="mt-2 space-y-1.5 text-xs text-slate-700">
                      {req.activityLog.map((step, idx) => (
                        <li
                          key={`${req.requestId}-admin-fp-${idx}`}
                          className="flex flex-wrap items-baseline gap-x-2"
                        >
                          <span className="font-mono text-[11px] text-slate-500">
                            {new Date(step.timestampMs).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          <span className="font-semibold text-[#0F766E]">
                            [{step.action.replace('_', ' ').toUpperCase()}]
                          </span>
                          <span className="font-semibold text-slate-900">
                            {step.actorName} ({ROLE_LABELS[step.actorRole]})
                          </span>
                          {step.note && (
                            <span className="text-slate-600">&mdash; {step.note}</span>
                          )}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                <AttachDocumentForm
                  request={req}
                  actorRole="admin"
                  onAttachDocument={onAddRequestDocument}
                />
              </article>
            );
          })}
        </div>
      )}

      {/* TAB 3: Payments & Partner COD Settlements Control Center */}
      {activeTab === 'settlements' && (
        <AdminSettlementsTab
          currentAdminName={currentAdminName}
          users={users}
          requests={requests}
          settlements={settlements}
          onCreateSettlement={onCreateSettlement}
          onUpdateSettlementStatus={onUpdateSettlementStatus}
          onDeleteSettlement={onDeleteSettlement}
        />
      )}

      {/* Credential Document Modal */}
      {previewDocUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Verification document for ${previewDocUser.fullName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold text-[#0F766E]">
                  {ROLE_LABELS[previewDocUser.role]} Credential Audit
                </p>
                <h3 className="mt-0.5 text-lg font-bold text-slate-950">
                  {previewDocUser.fullName}
                </h3>
                <p className="font-mono text-xs text-slate-600">
                  {previewDocUser.role === 'delivery_partner'
                    ? `Driving License: ${previewDocUser.drivingLicenseNumber}`
                    : `Registration No: ${previewDocUser.registrationNumber}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDocUser(null)}
                aria-label="Close document preview"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {previewDocUser.documentPhotoDataUrl && (
              <img
                src={previewDocUser.documentPhotoDataUrl}
                alt={`Uploaded credential for ${previewDocUser.fullName}`}
                className="mt-4 max-h-[340px] w-full rounded-xl border border-slate-200 object-contain bg-slate-50"
              />
            )}

            <div className="mt-5 flex justify-end gap-2">
              {previewDocUser.approvalStatus === 'pending' && (
                <button
                  type="button"
                  onClick={async () => {
                    await onUpdatePartnerStatus(previewDocUser.uid, 'approved');
                    setPreviewDocUser(null);
                  }}
                  className="min-h-[44px] rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                >
                  Approve Partner
                </button>
              )}
              <button
                type="button"
                onClick={() => setPreviewDocUser(null)}
                className="min-h-[44px] rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
