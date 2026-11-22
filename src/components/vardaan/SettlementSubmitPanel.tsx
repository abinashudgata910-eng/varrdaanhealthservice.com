import { ChangeEvent, FormEvent, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  IndianRupee,
  Receipt,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  PaymentSettlementRecord,
  ServiceRequestRecord,
  VardaanUser,
} from '../../types/vardaan';
import { compressImageFileToDataUrl } from '../../utils/imageCompressor';
import {
  computePartnerSettlementSummary,
  formatInr,
  generateSettlementId,
  getSettlementStatusLabel,
  sanitizeUtr,
  SettlementInputValidation,
  validateSettlementInput,
  VARDAAN_UPI,
} from '../../utils/settlements';
import { getServiceLabel } from '../../utils/vardaan';
import { UpiQrPaymentCard } from './UpiQrPaymentCard';

interface SettlementSubmitPanelProps {
  mode: 'customer' | 'partner_cod';
  currentUser: VardaanUser;
  relatedRequests: ServiceRequestRecord[];
  settlements: PaymentSettlementRecord[];
  onCreateSettlement: (record: PaymentSettlementRecord) => Promise<void>;
}

export function SettlementSubmitPanel({
  mode,
  currentUser,
  relatedRequests,
  settlements,
  onCreateSettlement,
}: SettlementSubmitPanelProps) {
  const isCodMode = mode === 'partner_cod';
  const defaultRequestId =
    relatedRequests[0]?.requestId || (isCodMode ? 'COD-BATCH' : 'ONLINE-CARE');

  const [requestId, setRequestId] = useState<string>(defaultRequestId);
  const [amountInput, setAmountInput] = useState<string>('');
  const [utrInput, setUtrInput] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [receiptPhotoName, setReceiptPhotoName] = useState<string>('');
  const [receiptPhotoDataUrl, setReceiptPhotoDataUrl] = useState<string>('');
  const [errors, setErrors] = useState<SettlementInputValidation>({});
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const mySettlements = settlements
    .filter(
      (s) =>
        s.submittedByUid === currentUser.uid ||
        (currentUser.phone && s.submittedByPhone === currentUser.phone)
    )
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const summary = computePartnerSettlementSummary(
    currentUser.uid,
    currentUser.phone,
    settlements
  );

  const parsedAmount = Number(amountInput);

  const handleReceiptUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setReceiptPhotoName(file.name);
      setReceiptPhotoDataUrl(dataUrl);
    } catch {
      // Ignore unreadable image
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSuccessMessage('');

    const normalizedRequestId =
      requestId.trim() || (isCodMode ? 'COD-BATCH' : 'ONLINE-CARE');
    const validation = validateSettlementInput({
      amountInr: amountInput,
      utrNumber: utrInput,
      requestId: normalizedRequestId,
      notes,
    });

    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const now = Date.now();
      const cleanUtr = sanitizeUtr(utrInput);
      const record: PaymentSettlementRecord = {
        settlementId: generateSettlementId(now),
        settlementType: isCodMode ? 'partner_cod_settlement' : 'customer_online_upi',
        requestId: normalizedRequestId,
        submittedByUid: currentUser.uid,
        submittedByName: currentUser.fullName,
        submittedByPhone: currentUser.phone,
        submittedByRole: currentUser.role,
        amountInr: Math.round(Number(amountInput) * 100) / 100,
        utrNumber: cleanUtr,
        upiIdPaidTo: VARDAAN_UPI.upiId,
        notes: notes.trim(),
        receiptPhotoName: receiptPhotoName || undefined,
        receiptPhotoDataUrl: receiptPhotoDataUrl || undefined,
        status: 'pending_verification',
        createdAtMs: now,
        updatedAtMs: now,
      };
      await onCreateSettlement(record);
      setAmountInput('');
      setUtrInput('');
      setNotes('');
      setReceiptPhotoName('');
      setReceiptPhotoDataUrl('');
      setSuccessMessage(
        isCodMode
          ? `COD Settlement ${record.settlementId} (${formatInr(record.amountInr)}, UTR ${cleanUtr}) submitted to Admin for verification.`
          : `UPI Payment proof ${record.settlementId} (${formatInr(record.amountInr)}, UTR ${cleanUtr}) submitted to Admin for confirmation.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label={isCodMode ? 'Partner COD Settlement Portal' : 'Customer Online UPI Payment'}
      className="mt-10 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E]">
            <IndianRupee className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {isCodMode
                ? 'Partner COD Remittance & Admin Reconciliation'
                : 'Online UPI Payment & Digital Receipt'}
            </span>
          </p>
          <h2 className="mt-1 text-xl font-bold text-slate-950">
            {isCodMode
              ? 'Settle Cash Collected from Customers (COD)'
              : 'Pay Online via Vardaan Health UPI QR'}
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            {isCodMode
              ? 'Transfer collected customer COD cash to Vardaan Health Care Union Bank UPI QR and record the UTR reference so Admin can verify and close your balance.'
              : 'Scan the official Vardaan Health Care QR code to settle your medicine, home care, ICU, or lab bill online and share the UPI UTR for Admin verification.'}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:min-w-[330px]">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">
              {isCodMode ? 'Verified Settled' : 'Verified Paid'}
            </p>
            <p className="mt-0.5 font-mono text-sm font-bold text-emerald-700 tabular-nums">
              {formatInr(summary.verifiedAmountInr)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Pending Review</p>
            <p className="mt-0.5 font-mono text-sm font-bold text-amber-700 tabular-nums">
              {formatInr(summary.pendingAmountInr)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Submissions</p>
            <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
              {summary.submittedCount}
            </p>
          </div>
        </div>
      </div>

      {/* QR Code + Submission Form Grid */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <UpiQrPaymentCard
            mode={mode}
            amountInr={Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : undefined}
            note={`${isCodMode ? 'COD' : 'UPI'} ${requestId} ${currentUser.fullName}`}
          />
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 lg:col-span-7"
        >
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <Receipt className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-950">
              {isCodMode
                ? 'Submit COD Settlement Details for Admin Approval'
                : 'Submit Online UPI Payment Proof'}
            </h3>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`stl-req-${mode}`}
                className="block text-xs font-semibold text-slate-800"
              >
                Linked Service Request *
              </label>
              <select
                id={`stl-req-${mode}`}
                value={requestId}
                onChange={(e) => setRequestId(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-950 focus:border-[#0F766E] focus:outline-none"
              >
                {relatedRequests.map((req) => (
                  <option key={req.requestId} value={req.requestId}>
                    {req.requestId} · {getServiceLabel(req.serviceType)} ({req.customerName})
                  </option>
                ))}
                <option value={isCodMode ? 'COD-BATCH' : 'ONLINE-CARE'}>
                  {isCodMode
                    ? 'COD-BATCH · Consolidated Daily COD Settlement'
                    : 'ONLINE-CARE · General Online Healthcare Payment'}
                </option>
              </select>
              {errors.requestId && (
                <p role="alert" className="mt-1 text-xs text-red-700">
                  {errors.requestId}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor={`stl-amount-${mode}`}
                className="block text-xs font-semibold text-slate-800"
              >
                {isCodMode ? 'COD Amount Remitted (₹) *' : 'Amount Paid Online (₹) *'}
              </label>
              <input
                id={`stl-amount-${mode}`}
                type="number"
                inputMode="decimal"
                min="1"
                max="500000"
                step="any"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="e.g., 1250"
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 font-mono text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
              />
              {errors.amountInr && (
                <p role="alert" className="mt-1 text-xs text-red-700">
                  {errors.amountInr}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor={`stl-utr-${mode}`}
              className="block text-xs font-semibold text-slate-800"
            >
              UPI UTR / Transaction Reference Number *
            </label>
            <input
              id={`stl-utr-${mode}`}
              type="text"
              value={utrInput}
              onChange={(e) => setUtrInput(e.target.value)}
              placeholder="e.g., 432910884721 (12-digit PhonePe / GPay / Paytm UTR)"
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 font-mono text-sm uppercase placeholder:normal-case text-slate-950 focus:border-[#0F766E] focus:outline-none"
            />
            {errors.utrNumber && (
              <p role="alert" className="mt-1 text-xs text-red-700">
                {errors.utrNumber}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor={`stl-notes-${mode}`}
              className="block text-xs font-semibold text-slate-800"
            >
              {isCodMode
                ? 'COD Collection Notes (Customer / Bill Details)'
                : 'Payment Remarks (Optional)'}
            </label>
            <textarea
              id={`stl-notes-${mode}`}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isCodMode
                  ? 'e.g., Cash collected from Saheed Nagar medicine delivery and remitted via GPay.'
                  : 'e.g., Paid for medicine order / Home ICU deposit.'
              }
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-950 focus:border-[#0F766E] focus:outline-none"
            />
            {errors.notes && (
              <p role="alert" className="mt-1 text-xs text-red-700">
                {errors.notes}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor={`stl-receipt-${mode}`}
              className="block text-xs font-semibold text-slate-800"
            >
              Upload UPI Payment Screenshot (Optional)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <Upload className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <span className="truncate max-w-[210px]">
                  {receiptPhotoName || 'Attach UPI confirmation screenshot'}
                </span>
              </div>
              <input
                id={`stl-receipt-${mode}`}
                type="file"
                accept="image/*"
                onChange={handleReceiptUpload}
                className="text-xs text-slate-600 file:mr-2.5 file:min-h-[34px] file:cursor-pointer file:rounded-md file:border-0 file:bg-slate-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
              />
            </div>
          </div>

          {successMessage && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>{successMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
          >
            <span>
              {submitting
                ? 'Submitting...'
                : isCodMode
                  ? 'Submit COD Settlement to Admin'
                  : 'Submit Online UPI Payment Proof'}
            </span>
          </button>
        </form>
      </div>

      {/* Personal Settlement History */}
      <div className="mt-7 border-t border-slate-200 pt-5">
        <h3 className="text-sm font-bold text-slate-950">
          {isCodMode
            ? `Your COD Settlement Ledger (${mySettlements.length})`
            : `Your Online UPI Payment History (${mySettlements.length})`}
        </h3>

        {mySettlements.length === 0 ? (
          <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
            {isCodMode
              ? 'No COD settlements submitted yet. Scan the Union Bank UPI QR above after collecting cash from customers and log your UTR.'
              : 'No online UPI payment proofs submitted yet.'}
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {mySettlements.map((item) => (
              <article
                key={item.settlementId}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-slate-900">
                      {item.settlementId}
                    </span>
                    <span aria-hidden="true">&middot;</span>
                    <span className="font-mono font-semibold text-[#0F766E]">
                      Req: {item.requestId}
                    </span>
                    <span aria-hidden="true">&middot;</span>
                    <span className="font-mono text-slate-600">
                      UTR: {item.utrNumber}
                    </span>
                  </div>
                  {item.notes && (
                    <p className="text-xs text-slate-700">{item.notes}</p>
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
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3 sm:flex-col sm:items-end">
                  <span className="font-mono text-base font-bold text-slate-950 tabular-nums">
                    {formatInr(item.amountInr)}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                      item.status === 'verified'
                        ? 'bg-emerald-100 text-emerald-800'
                        : item.status === 'rejected'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-amber-100 text-amber-900'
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
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
