import { FormEvent, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Eye,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  PaymentSettlementRecord,
  ServiceRequestRecord,
  SettlementStatus,
  SettlementType,
  UserRole,
  VardaanUser,
} from '../../types/vardaan';
import {
  computeSettlementStats,
  filterSettlements,
  formatInr,
  generateSettlementId,
  getSettlementStatusLabel,
  getSettlementTypeLabel,
  sanitizeUtr,
  validateSettlementInput,
  VARDAAN_UPI,
} from '../../utils/settlements';
import { ROLE_LABELS } from '../../utils/vardaan';
import { UpiQrPaymentCard } from './UpiQrPaymentCard';

interface AdminSettlementsTabProps {
  currentAdminName: string;
  users: VardaanUser[];
  requests: ServiceRequestRecord[];
  settlements: PaymentSettlementRecord[];
  onCreateSettlement: (record: PaymentSettlementRecord) => Promise<void>;
  onUpdateSettlementStatus: (
    settlementId: string,
    status: SettlementStatus,
    adminNote?: string,
    verifiedByName?: string
  ) => Promise<void>;
  onDeleteSettlement: (settlementId: string) => Promise<void>;
}

export function AdminSettlementsTab({
  currentAdminName,
  users,
  requests,
  settlements,
  onCreateSettlement,
  onUpdateSettlementStatus,
  onDeleteSettlement,
}: AdminSettlementsTabProps) {
  const [typeFilter, setTypeFilter] = useState<'all' | SettlementType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | SettlementStatus>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [previewReceipt, setPreviewReceipt] =
    useState<PaymentSettlementRecord | null>(null);

  const [showQrReference, setShowQrReference] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);

  // Manual settlement entry state
  const eligibleUsers = users.filter((u) => u.role !== 'admin');
  const [manualUserUid, setManualUserUid] = useState<string>(
    eligibleUsers[0]?.uid || ''
  );
  const [manualType, setManualType] = useState<SettlementType>(
    'partner_cod_settlement'
  );
  const [manualRequestId, setManualRequestId] = useState<string>(
    requests[0]?.requestId || 'COD-BATCH'
  );
  const [manualAmount, setManualAmount] = useState('');
  const [manualUtr, setManualUtr] = useState('');
  const [manualNotes, setManualNotes] = useState('');
  const [manualStatus, setManualStatus] = useState<SettlementStatus>('verified');
  const [manualError, setManualError] = useState('');
  const [manualBusy, setManualBusy] = useState(false);

  const stats = computeSettlementStats(settlements);
  const filtered = filterSettlements(settlements, {
    type: typeFilter,
    status: statusFilter,
    role: roleFilter,
    search: searchQuery,
  }).sort((a, b) => b.createdAtMs - a.createdAtMs);

  const handleConfirmReject = async (settlementId: string) => {
    await onUpdateSettlementStatus(
      settlementId,
      'rejected',
      rejectReason.trim() || 'UTR could not be matched in Union Bank of India statement.',
      currentAdminName
    );
    setRejectingId(null);
    setRejectReason('');
  };

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setManualError('');
    const chosenUser = eligibleUsers.find((u) => u.uid === manualUserUid);
    if (!chosenUser) {
      setManualError('Select a customer or partner account.');
      return;
    }

    const validation = validateSettlementInput({
      amountInr: manualAmount,
      utrNumber: manualUtr,
      requestId: manualRequestId.trim() || 'COD-BATCH',
      notes: manualNotes,
    });
    if (Object.keys(validation).length > 0) {
      setManualError(
        validation.amountInr ||
          validation.utrNumber ||
          validation.requestId ||
          validation.notes ||
          'Check settlement details.'
      );
      return;
    }

    setManualBusy(true);
    try {
      const now = Date.now();
      const record: PaymentSettlementRecord = {
        settlementId: generateSettlementId(now),
        settlementType: manualType,
        requestId: manualRequestId.trim() || 'COD-BATCH',
        submittedByUid: chosenUser.uid,
        submittedByName: chosenUser.fullName,
        submittedByPhone: chosenUser.phone,
        submittedByRole: chosenUser.role,
        amountInr: Math.round(Number(manualAmount) * 100) / 100,
        utrNumber: sanitizeUtr(manualUtr),
        upiIdPaidTo: VARDAAN_UPI.upiId,
        notes: manualNotes.trim() || 'Logged directly by Vardaan Health Admin.',
        status: manualStatus,
        adminNote:
          manualStatus === 'verified'
            ? 'Recorded & verified by Vardaan Health Admin.'
            : undefined,
        verifiedByName: manualStatus === 'verified' ? currentAdminName : undefined,
        verifiedAtMs: manualStatus === 'verified' ? now : undefined,
        createdAtMs: now,
        updatedAtMs: now,
      };
      await onCreateSettlement(record);
      setManualAmount('');
      setManualUtr('');
      setManualNotes('');
      setShowManualForm(false);
    } finally {
      setManualBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Financial Reconciliation Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total Verified Settled</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {formatInr(stats.verifiedAmountInr)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {stats.verifiedCount} verified transaction{stats.verifiedCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Pending Verification</p>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
            {formatInr(stats.pendingAmountInr)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {stats.pendingCount} awaiting Admin review
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Partner COD Settled</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#0F766E] tabular-nums">
            {formatInr(stats.partnerCodVerifiedInr)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Health: {formatInr(stats.healthPartnerSettledInr)} &middot; Delivery:{' '}
            {formatInr(stats.deliveryPartnerSettledInr)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Customer Online UPI</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-950 tabular-nums">
            {formatInr(stats.customerUpiVerifiedInr)}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-slate-500">
            {VARDAAN_UPI.upiId}
          </p>
        </div>
      </div>

      {/* Admin Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="text-base font-bold text-slate-950">
            Admin Payment &amp; COD Settlement Control
          </h2>
          <p className="text-xs text-slate-600">
            Verify customer online UPI payments and Health/Delivery Partner COD cash remittances settled to{' '}
            <span className="font-mono font-semibold text-slate-800">{VARDAAN_UPI.upiId}</span>.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowQrReference((prev) => !prev)}
            aria-expanded={showQrReference}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:border-[#0F766E] cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
            <span>{showQrReference ? 'Hide Official QR' : 'View Official UPI QR'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowManualForm((prev) => !prev)}
            aria-expanded={showManualForm}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#115E59] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showManualForm ? 'Close Manual Entry' : 'Record Manual Settlement'}</span>
          </button>
        </div>
      </div>

      {/* Expandable Official UPI QR Reference */}
      {showQrReference && (
        <div className="max-w-md">
          <UpiQrPaymentCard mode="partner_cod" compact />
        </div>
      )}

      {/* Expandable Manual Admin Settlement Form */}
      {showManualForm && (
        <form
          onSubmit={handleManualSubmit}
          noValidate
          className="space-y-4 rounded-xl border border-teal-200 bg-teal-50/40 p-5"
        >
          <h3 className="text-sm font-bold text-slate-950">
            Record Manual UPI Payment or Partner COD Settlement
          </h3>
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="adm-stl-type"
                className="block text-xs font-semibold text-slate-800"
              >
                Settlement Type *
              </label>
              <select
                id="adm-stl-type"
                value={manualType}
                onChange={(e) => setManualType(e.target.value as SettlementType)}
                className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-950"
              >
                <option value="partner_cod_settlement">Partner COD Settlement</option>
                <option value="customer_online_upi">Customer Online UPI Payment</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="adm-stl-user"
                className="block text-xs font-semibold text-slate-800"
              >
                Partner / Customer *
              </label>
              <select
                id="adm-stl-user"
                value={manualUserUid}
                onChange={(e) => setManualUserUid(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-950"
              >
                {eligibleUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.fullName} ({ROLE_LABELS[u.role]} · {u.phone})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="adm-stl-req"
                className="block text-xs font-semibold text-slate-800"
              >
                Request ID / Batch *
              </label>
              <select
                id="adm-stl-req"
                value={manualRequestId}
                onChange={(e) => setManualRequestId(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-950"
              >
                {requests.map((r) => (
                  <option key={r.requestId} value={r.requestId}>
                    {r.requestId} ({r.customerName})
                  </option>
                ))}
                <option value="COD-BATCH">COD-BATCH (Consolidated COD)</option>
                <option value="ONLINE-CARE">ONLINE-CARE (Direct UPI)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="adm-stl-amt"
                className="block text-xs font-semibold text-slate-800"
              >
                Amount (₹) *
              </label>
              <input
                id="adm-stl-amt"
                type="number"
                min="1"
                max="500000"
                step="any"
                value={manualAmount}
                onChange={(e) => setManualAmount(e.target.value)}
                placeholder="1500"
                className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="adm-stl-utr"
                className="block text-xs font-semibold text-slate-800"
              >
                UPI UTR / Reference No. *
              </label>
              <input
                id="adm-stl-utr"
                type="text"
                value={manualUtr}
                onChange={(e) => setManualUtr(e.target.value)}
                placeholder="432910884721"
                className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs uppercase text-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="adm-stl-status"
                className="block text-xs font-semibold text-slate-800"
              >
                Initial Status *
              </label>
              <select
                id="adm-stl-status"
                value={manualStatus}
                onChange={(e) => setManualStatus(e.target.value as SettlementStatus)}
                className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-950"
              >
                <option value="verified">Verified &amp; Settled</option>
                <option value="pending_verification">Pending Verification</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="adm-stl-notes"
              className="block text-xs font-semibold text-slate-800"
            >
              Notes / Bank Statement Reference
            </label>
            <input
              id="adm-stl-notes"
              type="text"
              value={manualNotes}
              onChange={(e) => setManualNotes(e.target.value)}
              placeholder="e.g., Reconciled with Union Bank credit SMS"
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-950"
            />
          </div>

          {manualError && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {manualError}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={manualBusy}
              className="min-h-[40px] rounded-lg bg-[#0F766E] px-5 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
            >
              {manualBusy ? 'Saving...' : 'Save Settlement Entry'}
            </button>
            <button
              type="button"
              onClick={() => setShowManualForm(false)}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Filters & Search Bar */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All Types'],
                ['partner_cod_settlement', 'Partner COD Settlements'],
                ['customer_online_upi', 'Customer Online UPI'],
              ] as ['all' | SettlementType, string][]
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`min-h-[36px] rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                  typeFilter === t
                    ? 'border-slate-950 bg-slate-950 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All Status'],
                ['pending_verification', 'Pending'],
                ['verified', 'Verified'],
                ['rejected', 'Rejected'],
              ] as ['all' | SettlementStatus, string][]
            ).map(([s, label]) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`min-h-[36px] rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                  statusFilter === s
                    ? 'border-[#0F766E] bg-teal-50 text-[#0F766E]'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All Roles'],
                ['health_partner', 'Health Partners'],
                ['delivery_partner', 'Delivery Partners'],
                ['customer', 'Customers'],
              ] as ['all' | UserRole, string][]
            ).map(([r, label]) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`min-h-[34px] rounded-lg border px-2.5 text-[11px] font-semibold cursor-pointer ${
                  roleFilter === r
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search settlements by UTR, Request ID, or name"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search UTR, Req ID, Partner..."
              className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-950 focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Settlements Ledger */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-bold text-slate-900">
            No matching payment or COD settlement records
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Adjust filters above or record a new settlement entry.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((item) => (
            <article
              key={item.settlementId}
              className="rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                        item.settlementType === 'partner_cod_settlement'
                          ? 'bg-teal-50 text-[#0F766E]'
                          : 'bg-slate-100 text-slate-800'
                      }`}
                    >
                      {getSettlementTypeLabel(item.settlementType)}
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      {item.settlementId}
                    </span>
                    <span aria-hidden="true">&middot;</span>
                    <span className="font-mono text-slate-600">
                      Req: {item.requestId}
                    </span>
                    <span aria-hidden="true">&middot;</span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold uppercase ${
                        item.status === 'verified'
                          ? 'text-emerald-700'
                          : item.status === 'rejected'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {item.status === 'verified' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : item.status === 'rejected' ? (
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{getSettlementStatusLabel(item.status)}</span>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-3">
                    <h3 className="text-base font-bold text-slate-950">
                      {item.submittedByName}
                    </h3>
                    <span className="text-xs text-slate-600">
                      {ROLE_LABELS[item.submittedByRole]} &middot; +91 {item.submittedByPhone}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700">
                    UPI UTR:{' '}
                    <strong className="font-mono text-slate-950">{item.utrNumber}</strong>{' '}
                    &middot; Paid To:{' '}
                    <span className="font-mono text-slate-700">{item.upiIdPaidTo}</span>
                  </p>

                  {item.notes && (
                    <p className="text-xs text-slate-600">Note: {item.notes}</p>
                  )}

                  {item.adminNote && (
                    <p
                      className={`text-xs font-medium ${
                        item.status === 'rejected'
                          ? 'text-red-700'
                          : 'text-emerald-800'
                      }`}
                    >
                      Admin Remark: {item.adminNote}
                      {item.verifiedByName ? ` (${item.verifiedByName})` : ''}
                    </p>
                  )}
                </div>

                {/* Amount & Admin Control Buttons */}
                <div className="flex flex-col items-start gap-3 lg:items-end">
                  <p className="font-mono text-xl font-bold text-slate-950 tabular-nums">
                    {formatInr(item.amountInr)}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.receiptPhotoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewReceipt(item)}
                        aria-label={`Inspect payment receipt for ${item.settlementId}`}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:border-slate-900 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View Receipt</span>
                      </button>
                    )}

                    {item.status !== 'verified' && (
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateSettlementStatus(
                            item.settlementId,
                            'verified',
                            'Confirmed in Union Bank of India account.',
                            currentAdminName
                          )
                        }
                        aria-label={`Verify settlement ${item.settlementId}`}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Verify &amp; Mark Settled</span>
                      </button>
                    )}

                    {item.status !== 'rejected' && (
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingId(item.settlementId);
                          setRejectReason(item.adminNote || '');
                          setDeletingId(null);
                        }}
                        aria-label={`Reject settlement ${item.settlementId}`}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    )}

                    {item.status !== 'pending_verification' && (
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateSettlementStatus(
                            item.settlementId,
                            'pending_verification',
                            'Re-opened for Admin audit.',
                            currentAdminName
                          )
                        }
                        aria-label={`Revert ${item.settlementId} to pending`}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-slate-900 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Mark Pending</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setDeletingId(item.settlementId);
                        setRejectingId(null);
                      }}
                      aria-label={`Delete settlement ${item.settlementId}`}
                      className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 text-slate-500 hover:border-red-300 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Inline Reject Reason Bar */}
              {rejectingId === item.settlementId && (
                <div className="mt-4 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50/70 p-4 sm:flex-row sm:items-center">
                  <div className="flex-1">
                    <label
                      htmlFor={`rej-note-${item.settlementId}`}
                      className="block text-xs font-semibold text-red-900"
                    >
                      Rejection Remark (visible to {item.submittedByName})
                    </label>
                    <input
                      id={`rej-note-${item.settlementId}`}
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="e.g., UTR not found in Union Bank statement / amount mismatch"
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-red-200 bg-white px-3 text-xs text-slate-900"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleConfirmReject(item.settlementId)}
                      className="min-h-[38px] rounded-lg bg-red-700 px-4 text-xs font-semibold text-white hover:bg-red-800 cursor-pointer"
                    >
                      Confirm Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => setRejectingId(null)}
                      className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Inline Delete Confirm Bar */}
              {deletingId === item.settlementId && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/70 p-3.5">
                  <p className="text-xs font-semibold text-red-900">
                    Permanently delete settlement record {item.settlementId}?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await onDeleteSettlement(item.settlementId);
                        setDeletingId(null);
                      }}
                      className="min-h-[36px] rounded-lg bg-red-700 px-3.5 text-xs font-semibold text-white hover:bg-red-800 cursor-pointer"
                    >
                      Delete Permanently
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingId(null)}
                      className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Payment Receipt Preview Modal */}
      {previewReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Payment receipt for ${previewReceipt.settlementId}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold text-[#0F766E]">
                  {getSettlementTypeLabel(previewReceipt.settlementType)} Receipt
                </p>
                <h3 className="mt-0.5 text-lg font-bold text-slate-950">
                  {previewReceipt.submittedByName} &middot; {formatInr(previewReceipt.amountInr)}
                </h3>
                <p className="font-mono text-xs text-slate-600">
                  UTR: {previewReceipt.utrNumber} &middot; Req: {previewReceipt.requestId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReceipt(null)}
                aria-label="Close receipt preview"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {previewReceipt.receiptPhotoDataUrl && (
              <img
                src={previewReceipt.receiptPhotoDataUrl}
                alt={`Uploaded UPI payment screenshot for ${previewReceipt.settlementId}`}
                className="mt-4 max-h-[360px] w-full rounded-xl border border-slate-200 bg-slate-50 object-contain"
              />
            )}

            <div className="mt-5 flex justify-end gap-2">
              {previewReceipt.status !== 'verified' && (
                <button
                  type="button"
                  onClick={async () => {
                    await onUpdateSettlementStatus(
                      previewReceipt.settlementId,
                      'verified',
                      'Receipt verified in Union Bank statement.',
                      currentAdminName
                    );
                    setPreviewReceipt(null);
                  }}
                  className="min-h-[42px] rounded-lg bg-emerald-700 px-5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                >
                  Verify &amp; Mark Settled
                </button>
              )}
              <button
                type="button"
                onClick={() => setPreviewReceipt(null)}
                className="min-h-[42px] rounded-lg border border-slate-300 px-4 text-xs font-semibold text-slate-800 cursor-pointer"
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
