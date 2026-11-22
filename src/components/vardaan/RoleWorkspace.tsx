import {
  AlertTriangle,
  Clock,
  LogOut,
  Plus,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  ApprovalStatus,
  RequestStatus,
  ServiceRequestRecord,
  VardaanUser,
} from '../../types/vardaan';
import {
  canPartnerAccessJobs,
  computeSlaRemaining,
  getServiceLabel,
  ROLE_LABELS,
  VARDAAN_BRAND,
} from '../../utils/vardaan';
import { AdminDashboard } from './AdminDashboard';

interface RoleWorkspaceProps {
  currentUser: VardaanUser;
  users: VardaanUser[];
  requests: ServiceRequestRecord[];
  nowMs: number;
  onSignOut: () => void;
  onBookNew: () => void;
  onUpdatePartnerStatus: (
    uid: string,
    status: ApprovalStatus,
    reason?: string
  ) => Promise<void>;
  onUpdateRequest: (
    requestId: string,
    patch: Partial<ServiceRequestRecord>
  ) => Promise<void>;
}

export function RoleWorkspace({
  currentUser,
  users,
  requests,
  nowMs,
  onSignOut,
  onBookNew,
  onUpdatePartnerStatus,
  onUpdateRequest,
}: RoleWorkspaceProps) {
  // Always read the latest user status from state so Admin approval or termination takes effect instantaneously!
  const liveUser =
    users.find((u) => u.uid === currentUser.uid) || currentUser;

  const isTerminated =
    liveUser.approvalStatus === 'terminated' ||
    liveUser.approvalStatus === 'rejected';
  const isPending = liveUser.approvalStatus === 'pending';

  const visibleRequests =
    liveUser.role === 'customer'
      ? requests.filter(
          (r) =>
            r.customerId === liveUser.uid || r.customerPhone === liveUser.phone
        )
      : liveUser.role === 'doctor'
        ? requests.filter(
            (r) =>
              r.assignedDoctorId === liveUser.uid ||
              r.serviceType === 'home_icu' ||
              r.serviceType === 'home_treatment'
          )
        : liveUser.role === 'health_partner'
          ? requests.filter(
              (r) =>
                r.assignedPartnerId === liveUser.uid ||
                (r.assignedPartnerId === '' &&
                  (r.serviceType === 'home_treatment' ||
                    r.serviceType === 'home_icu' ||
                    r.serviceType === 'sample_collection'))
            )
          : requests.filter(
              (r) =>
                r.assignedPartnerId === liveUser.uid ||
                (r.assignedPartnerId === '' &&
                  r.serviceType === 'medicine_delivery')
            );

  const nextStatusFor = (status: RequestStatus): RequestStatus | null => {
    if (status === 'requested' || status === 'assigned') return 'en_route';
    if (status === 'en_route') return 'in_progress';
    if (status === 'in_progress') return 'completed';
    return null;
  };

  return (
    <section className="mx-auto max-w-[1160px] px-4 py-10 sm:px-6 lg:px-8">
      {/* Top Session Bar */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="text-[#0F766E]">{ROLE_LABELS[liveUser.role]} Workspace</span>
            <span aria-hidden="true">&middot;</span>
            <span className="font-mono text-slate-600">+91 {liveUser.phone} (OTP Verified)</span>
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
        </div>

        <div className="flex flex-wrap items-center gap-3">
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
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:border-slate-900 cursor-pointer"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Switch Role / Sign Out</span>
          </button>
        </div>
      </div>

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
            </div>
          </div>
        </div>
      )}

      {/* Admin Console */}
      {liveUser.role === 'admin' && !isTerminated && (
        <div className="mt-8">
          <AdminDashboard
            users={users}
            requests={requests}
            nowMs={nowMs}
            onUpdatePartnerStatus={onUpdatePartnerStatus}
            onAssignRequest={onUpdateRequest}
          />
        </div>
      )}

      {/* Approved Customer / Doctor / Health Partner / Delivery Partner Operational View */}
      {liveUser.role !== 'admin' && canPartnerAccessJobs(liveUser) && (
        <div className="mt-8 space-y-5">
          {liveUser.role !== 'customer' && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-semibold text-emerald-900">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>
                Admin Verified &amp; Active {ROLE_LABELS[liveUser.role]} &middot; Maintain
                60-minute SLA on all assigned home visits.
              </span>
            </div>
          )}

          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-950">
              {liveUser.role === 'customer'
                ? `Your 1-Hour Care Requests (${visibleRequests.length})`
                : `Active 1-Hour Queue (${visibleRequests.length})`}
            </h2>
          </div>

          {visibleRequests.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
              <Clock className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
              <p className="mt-3 text-base font-bold text-slate-900">
                No active requests right now
              </p>
              <p className="mt-1 text-sm text-slate-600">
                {liveUser.role === 'customer'
                  ? 'Book medicine delivery, home treatment, Home ICU, or lab sample collection and track arrival within 60 minutes.'
                  : 'New customer requests assigned to your roster will appear here immediately.'}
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
              {visibleRequests.map((req) => {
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
                          Partner: {req.assignedPartnerName || 'Assigning within minutes'}
                          {req.assignedDoctorName
                            ? ` · Doctor: ${req.assignedDoctorName}`
                            : ''}
                        </p>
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

                        {isPartner && req.assignedPartnerId === '' && liveUser.role !== 'doctor' && (
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateRequest(req.requestId, {
                                assignedPartnerId: liveUser.uid,
                                assignedPartnerName: liveUser.fullName,
                                assignedPartnerRole: liveUser.role,
                                status: 'assigned',
                              })
                            }
                            className="min-h-[42px] rounded-lg bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#115E59] cursor-pointer"
                          >
                            Accept 1-Hr Job
                          </button>
                        )}

                        {isPartner &&
                          nextStatus &&
                          (req.assignedPartnerId === liveUser.uid ||
                            req.assignedDoctorId === liveUser.uid) && (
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
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
