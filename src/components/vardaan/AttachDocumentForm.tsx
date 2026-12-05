import { ChangeEvent, FormEvent, useState } from 'react';
import { Check, FilePlus2, FileText, Receipt, Stethoscope, Upload, X } from 'lucide-react';
import {
  RequestDocumentCategory,
  ServiceRequestRecord,
  UserRole,
} from '../../types/vardaan';
import {
  DOCUMENT_CATEGORY_LABELS,
  NewRequestDocumentInput,
  validateNewDocumentInput,
} from '../../utils/customerHistory';
import { formatInr } from '../../utils/settlements';

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_failed'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      if (file.type === 'image/svg+xml' && rawUrl.length <= 180_000) {
        resolve(rawUrl);
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('decode_failed'));
      img.onload = () => {
        const maxSide = 960;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

interface AttachDocumentFormProps {
  request: ServiceRequestRecord;
  actorRole: UserRole;
  onAttachDocument: (
    requestId: string,
    payload: NewRequestDocumentInput
  ) => Promise<{ ok: boolean; error?: string }>;
}

function defaultCategoryForRole(role: UserRole): RequestDocumentCategory {
  if (role === 'delivery_partner') return 'medicine_bill';
  if (role === 'doctor') return 'prescription';
  if (role === 'health_partner') return 'report';
  return 'medicine_bill';
}

export function AttachDocumentForm({
  request,
  actorRole,
  onAttachDocument,
}: AttachDocumentFormProps) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<RequestDocumentCategory>(
    defaultCategoryForRole(actorRole)
  );
  const [title, setTitle] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [amountInr, setAmountInr] = useState('');
  const [notes, setNotes] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileDataUrl, setFileDataUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const existingDocs = Array.isArray(request.documents) ? request.documents : [];

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please upload a clear image photo or scan (JPG, PNG, or WebP).');
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file);
      setFileName(file.name);
      setFileDataUrl(compressed);
    } catch {
      setError('Unable to read the selected image file. Please try another photo.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const payload: NewRequestDocumentInput = {
      category,
      title,
      notes,
      amountInr: category === 'medicine_bill' || amountInr ? amountInr : undefined,
      billNumber: billNumber || undefined,
      fileName: fileName || undefined,
      fileDataUrl: fileDataUrl || undefined,
    };

    const validation = validateNewDocumentInput(payload);
    if (!validation.ok) {
      setError(validation.error);
      return;
    }

    setBusy(true);
    try {
      const res = await onAttachDocument(request.requestId, payload);
      if (!res.ok) {
        setError(res.error || 'Could not attach document to customer history.');
        return;
      }
      setTitle('');
      setBillNumber('');
      setAmountInr('');
      setNotes('');
      setFileName('');
      setFileDataUrl('');
      setSuccess(
        `${DOCUMENT_CATEGORY_LABELS[category]} saved to ${request.customerName}'s History.`
      );
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 border-t border-slate-100 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="font-semibold text-slate-800">
            Customer History Records ({existingDocs.length})
          </span>
          {existingDocs.length > 0 && (
            <span className="text-slate-500">
              {existingDocs
                .slice(0, 3)
                .map((d) =>
                  d.category === 'medicine_bill' && typeof d.amountInr === 'number'
                    ? `${d.title} (${formatInr(d.amountInr)})`
                    : d.title
                )
                .join(' · ')}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setOpen((prev) => !prev);
            setError('');
            setSuccess('');
          }}
          aria-expanded={open}
          aria-label={`Attach report, prescription, or medicine bill for ${request.requestId}`}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/70 px-3 text-xs font-semibold text-[#0F766E] hover:bg-teal-100/70 cursor-pointer"
        >
          <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{open ? 'Close Form' : 'Add Report / Prescription / Bill'}</span>
        </button>
      </div>

      {success && !open && (
        <p
          role="status"
          className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-700"
        >
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{success}</span>
        </p>
      )}

      {open && (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-900">
              Attach Medical Record or Bill to {request.requestId} ({request.customerName})
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close attach document form"
              className="rounded-md p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div
            className="grid grid-cols-3 gap-2"
            role="group"
            aria-label="Select document category"
          >
            {(
              [
                ['report', 'Lab / Report', FileText],
                ['prescription', 'Prescription', Stethoscope],
                ['medicine_bill', 'Medicine Bill', Receipt],
              ] as [RequestDocumentCategory, string, typeof FileText][]
            ).map(([cat, label, Icon]) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  setError('');
                }}
                className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold cursor-pointer ${
                  category === cat
                    ? 'border-[#0F766E] bg-[#0F766E] text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className={category === 'medicine_bill' ? '' : 'sm:col-span-2'}>
              <label
                htmlFor={`doc-title-${request.requestId}`}
                className="block text-[11px] font-semibold text-slate-700"
              >
                Document Title *
              </label>
              <input
                id={`doc-title-${request.requestId}`}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  category === 'report'
                    ? 'e.g., Fasting HbA1c & CBC Diagnostic Report'
                    : category === 'prescription'
                      ? 'e.g., Dr. Consultation Prescription & Dosage'
                      : 'e.g., Vardaan Pharmacy Medicine Bill'
                }
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            {category === 'medicine_bill' && (
              <div>
                <label
                  htmlFor={`doc-amount-${request.requestId}`}
                  className="block text-[11px] font-semibold text-slate-700"
                >
                  Total Bill Amount (₹) *
                </label>
                <input
                  id={`doc-amount-${request.requestId}`}
                  type="number"
                  min={1}
                  step="0.01"
                  value={amountInr}
                  onChange={(e) => setAmountInr(e.target.value)}
                  placeholder="e.g., 640"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label
                htmlFor={`doc-ref-${request.requestId}`}
                className="block text-[11px] font-semibold text-slate-700"
              >
                {category === 'medicine_bill'
                  ? 'Invoice / Bill Number (Optional)'
                  : 'Report / Reference ID (Optional)'}
              </label>
              <input
                id={`doc-ref-${request.requestId}`}
                type="text"
                value={billNumber}
                onChange={(e) => setBillNumber(e.target.value)}
                placeholder="e.g., VH-INV-8821"
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor={`doc-file-${request.requestId}`}
                className="block text-[11px] font-semibold text-slate-700"
              >
                Upload Photo / Scan (Optional)
              </label>
              <label
                htmlFor={`doc-file-${request.requestId}`}
                className="mt-1 flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-3 text-xs text-slate-600 hover:border-[#0F766E]"
              >
                <Upload className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                <span className="truncate">
                  {fileName || 'Choose report / Rx / bill image'}
                </span>
                <input
                  id={`doc-file-${request.requestId}`}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          <div>
            <label
              htmlFor={`doc-notes-${request.requestId}`}
              className="block text-[11px] font-semibold text-slate-700"
            >
              {category === 'report'
                ? 'Test Findings / Vitals Summary'
                : category === 'prescription'
                  ? 'Medicines, Dosage & Doctor Instructions'
                  : 'Itemized Medicines & Charges'}
            </label>
            <textarea
              id={`doc-notes-${request.requestId}`}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                category === 'report'
                  ? 'e.g., HbA1c 6.4%, Fasting Glucose 104 mg/dL, BP 122/78 mmHg'
                  : category === 'prescription'
                    ? 'e.g., Tab. Metformin 500mg 1-0-1 after meals for 30 days'
                    : 'e.g., Paracetamol 650mg x2, Azithromycin 500mg x1, ORS x2'
              }
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[40px] rounded-lg bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Saving...' : 'Save to Customer History'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
