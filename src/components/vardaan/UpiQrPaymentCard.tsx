import { useState } from 'react';
import { Check, Copy, QrCode, Smartphone } from 'lucide-react';
import { buildUpiPaymentLink, formatInr, VARDAAN_UPI } from '../../utils/settlements';

interface UpiQrPaymentCardProps {
  mode: 'customer' | 'partner_cod';
  amountInr?: number;
  note?: string;
  compact?: boolean;
}

export function UpiQrPaymentCard({
  mode,
  amountInr,
  note,
  compact = false,
}: UpiQrPaymentCardProps) {
  const [copied, setCopied] = useState(false);

  const upiLink = buildUpiPaymentLink({
    amountInr,
    note:
      note ||
      (mode === 'partner_cod'
        ? 'Vardaan Partner COD Settlement'
        : 'Vardaan Health Online Payment'),
  });

  const handleCopyUpi = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(VARDAAN_UPI.upiId);
      } else {
        const temp = document.createElement('textarea');
        temp.value = VARDAAN_UPI.upiId;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  };

  return (
    <div
      data-testid={`upi-qr-card-${mode}`}
      className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E]">
            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {mode === 'partner_cod'
                ? 'Official COD Settlement QR · Union Bank of India'
                : 'Official Online UPI Payment · Union Bank of India'}
            </span>
          </p>
          <h3 className="mt-1 text-base font-bold text-slate-950">
            {VARDAAN_UPI.merchantName}
          </h3>
        </div>
        {amountInr !== undefined && Number.isFinite(amountInr) && amountInr > 0 && (
          <span className="font-mono text-sm font-bold text-[#0F766E] tabular-nums">
            {formatInr(amountInr)}
          </span>
        )}
      </div>

      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
        {mode === 'partner_cod'
          ? 'Scan this official Vardaan Health Care QR using PhonePe, Google Pay, Paytm, or BHIM to remit Cash-on-Delivery (COD) collected from customers, then submit the UTR below for Admin verification.'
          : 'Scan this official Vardaan Health Care QR with any UPI app (PhonePe, GPay, Paytm, BHIM) to pay online securely. Enter your UPI UTR reference below for instant Admin confirmation.'}
      </p>

      <div className="mt-4 flex flex-col items-center rounded-xl border border-slate-200 bg-white p-3">
        <div
          className={`overflow-hidden rounded-[20px] border border-slate-100 bg-white ${
            compact ? 'w-[208px]' : 'w-[248px]'
          }`}
        >
          <img
            src={VARDAAN_UPI.qrImagePath}
            alt="Vardaan Health Care Union Bank of India Official UPI QR Code (vardaanhealthcare@uboi)"
            className="block h-auto w-full scale-[1.03] object-contain"
          />
        </div>
      </div>

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-slate-500">Official UPI ID</p>
          <p className="truncate font-mono text-xs font-bold text-slate-950 sm:text-sm">
            {VARDAAN_UPI.upiId}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyUpi}
            aria-label="Copy Vardaan Health UPI ID"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-[#0F766E] hover:text-[#0F766E] cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                <span className="text-emerald-700">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy UPI ID</span>
              </>
            )}
          </button>
          <a
            href={upiLink}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
          >
            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open UPI App</span>
          </a>
        </div>
      </div>
    </div>
  );
}
