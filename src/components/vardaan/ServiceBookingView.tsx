import { ChangeEvent, FormEvent, useState } from 'react';
import { CheckCircle2, Clock, ExternalLink, Upload } from 'lucide-react';
import {
  ServiceBookingPayload,
  ServiceRequestRecord,
  ServiceType,
  VardaanUser,
} from '../../types/vardaan';
import { compressImageFileToDataUrl } from '../../utils/imageCompressor';
import {
  BookingValidationErrors,
  buildVardaanWhatsAppUrl,
  generateRequestId,
  getServiceLabel,
  normalizeIndianMobile,
  SERVICE_CATALOG,
  validateServiceBooking,
  VARDAAN_BRAND,
} from '../../utils/vardaan';

interface ServiceBookingViewProps {
  initialService: ServiceType;
  currentUser: VardaanUser | null;
  onCreateRequest: (record: ServiceRequestRecord) => Promise<void>;
  onGoToPortal: () => void;
}

export function ServiceBookingView({
  initialService,
  currentUser,
  onCreateRequest,
  onGoToPortal,
}: ServiceBookingViewProps) {
  const [serviceType, setServiceType] = useState<ServiceType>(initialService);
  const [customerName, setCustomerName] = useState(currentUser?.fullName || '');
  const [customerPhone, setCustomerPhone] = useState(currentUser?.phone || '');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [notes, setNotes] = useState('');
  const [prescriptionName, setPrescriptionName] = useState('');
  const [prescriptionPhotoDataUrl, setPrescriptionPhotoDataUrl] = useState('');
  const [errors, setErrors] = useState<BookingValidationErrors>({});
  const [createdRecord, setCreatedRecord] = useState<ServiceRequestRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handlePrescriptionUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setPrescriptionName(file.name);
      setPrescriptionPhotoDataUrl(dataUrl);
    } catch {
      // ignore invalid image
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const payload: ServiceBookingPayload = {
      serviceType,
      customerName,
      customerPhone,
      address,
      pincode,
      notes,
      prescriptionPhotoDataUrl,
    };
    const validation = validateServiceBooking(payload);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const now = Date.now();
      const record: ServiceRequestRecord = {
        requestId: generateRequestId(),
        customerId: currentUser?.uid || `cust-${normalizeIndianMobile(customerPhone)}`,
        customerName: customerName.trim(),
        customerPhone: normalizeIndianMobile(customerPhone),
        serviceType,
        address: address.trim(),
        pincode: pincode.trim(),
        notes: notes.trim(),
        prescriptionPhotoDataUrl: prescriptionPhotoDataUrl || undefined,
        status: 'requested',
        assignedPartnerId: '',
        assignedPartnerName: '',
        assignedPartnerRole: '',
        assignedDoctorId: '',
        assignedDoctorName: '',
        slaMinutes: 60,
        createdAtMs: now,
        updatedAtMs: now,
      };
      await onCreateRequest(record);
      setCreatedRecord(record);
    } finally {
      setSubmitting(false);
    }
  };

  if (createdRecord) {
    const waText = [
      `Namaste Vardaan Health! Urgent 1-Hour Care Request: ${createdRecord.requestId}`,
      `Service: ${getServiceLabel(createdRecord.serviceType)}`,
      `Patient: ${createdRecord.customerName}`,
      `Phone: +91 ${createdRecord.customerPhone}`,
      `Address: ${createdRecord.address} - ${createdRecord.pincode}`,
      createdRecord.notes ? `Notes: ${createdRecord.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    return (
      <section className="mx-auto max-w-[820px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <CheckCircle2
              className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700"
              aria-hidden="true"
            />
            <div>
              <p className="font-mono text-xs font-semibold text-emerald-700">
                Request {createdRecord.requestId} Generated &middot; 60:00 SLA Clock Started
              </p>
              <h1 className="mt-1 text-2xl font-bold text-slate-950">
                {getServiceLabel(createdRecord.serviceType)} Confirmed
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                Our Admin dispatch desk has received your request. An approved Vardaan
                Health specialist will reach your doorstep within 1 hour.
              </p>
            </div>
          </div>

          <dl className="mt-6 grid gap-4 border-t border-slate-200 pt-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-500">Patient / Contact</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {createdRecord.customerName} (+91 {createdRecord.customerPhone})
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">1-Hour SLA Target</dt>
              <dd className="mt-0.5 font-mono font-semibold text-[#0F766E]">
                Within 60 minutes of booking
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-slate-500">Home Address</dt>
              <dd className="mt-0.5 font-medium text-slate-800">
                {createdRecord.address} &ndash; {createdRecord.pincode}
              </dd>
            </div>
          </dl>

          <div className="mt-7 flex flex-wrap gap-3">
            <a
              href={buildVardaanWhatsAppUrl(waText)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166534]"
            >
              <span>Share Request on WhatsApp ({VARDAAN_BRAND.phoneRaw})</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={onGoToPortal}
              className="inline-flex min-h-[44px] items-center rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#115E59] cursor-pointer"
            >
              Track Live 1-Hour Countdown
            </button>
            <button
              type="button"
              onClick={() => {
                setCreatedRecord(null);
                setNotes('');
              }}
              className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:border-slate-900 cursor-pointer"
            >
              Book Another Service
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-[960px] px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-slate-200 pb-6">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#0F766E]">
          <Clock className="h-4 w-4" aria-hidden="true" />
          <span>Guaranteed Fulfillment Within 1 Hour of Request Generation</span>
        </div>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">
          Book 1-Hour Home Healthcare
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Choose a service below and enter your address. Need immediate emergency support?
          Call or WhatsApp <strong className="font-mono">{VARDAAN_BRAND.phoneDisplay}</strong>.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="mt-7 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"
      >
        {/* 4 Service Options */}
        <div>
          <p className="text-xs font-semibold text-slate-800">Select Healthcare Service *</p>
          <div
            role="group"
            aria-label="Select Vardaan Health service"
            className="mt-2.5 grid gap-3 sm:grid-cols-2"
          >
            {SERVICE_CATALOG.map((service) => {
              const selected = serviceType === service.id;
              return (
                <button
                  key={service.id}
                  type="button"
                  onClick={() => setServiceType(service.id)}
                  aria-pressed={selected}
                  className={`flex min-h-[72px] flex-col items-start justify-center rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#0F766E] bg-teal-50/60 text-slate-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                  }`}
                >
                  <span className="text-sm font-bold">{service.title}</span>
                  <span className="mt-0.5 text-xs text-slate-500">
                    {service.slaLabel} &middot; {service.startingFee}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="book-name"
              className="block text-xs font-semibold text-slate-800"
            >
              Patient / Family Contact Name *
            </label>
            <input
              id="book-name"
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g., Abinash Udgata"
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 px-3.5 text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
            />
            {errors.customerName && (
              <p role="alert" className="mt-1 text-xs text-red-700">
                {errors.customerName}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="book-phone"
              className="block text-xs font-semibold text-slate-800"
            >
              Mobile Number (10 digits) *
            </label>
            <input
              id="book-phone"
              type="tel"
              inputMode="numeric"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="9861312048"
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 px-3.5 font-mono text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
            />
            {errors.customerPhone && (
              <p role="alert" className="mt-1 text-xs text-red-700">
                {errors.customerPhone}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-12">
          <div className="sm:col-span-9">
            <label
              htmlFor="book-address"
              className="block text-xs font-semibold text-slate-800"
            >
              Complete Home Address &amp; Landmark *
            </label>
            <input
              id="book-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="House/Flat No., Street, Locality, City"
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 px-3.5 text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
            />
            {errors.address && (
              <p role="alert" className="mt-1 text-xs text-red-700">
                {errors.address}
              </p>
            )}
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="book-pincode"
              className="block text-xs font-semibold text-slate-800"
            >
              PIN Code *
            </label>
            <input
              id="book-pincode"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              placeholder="751007"
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 px-3.5 font-mono text-sm text-slate-950 tabular-nums focus:border-[#0F766E] focus:outline-none"
            />
            {errors.pincode && (
              <p role="alert" className="mt-1 text-xs text-red-700">
                {errors.pincode}
              </p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="book-notes"
            className="block text-xs font-semibold text-slate-800"
          >
            Medicine List / Symptoms / Home ICU Equipment Notes
          </label>
          <textarea
            id="book-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Share medicine names, required tests, IV order, or oxygen/monitor needs..."
            className="mt-1.5 w-full rounded-lg border border-slate-200 p-3.5 text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="book-rx"
            className="block text-xs font-semibold text-slate-800"
          >
            Upload Prescription Photo (Optional)
          </label>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
            <div className="flex items-center gap-2.5 text-xs text-slate-600">
              <Upload className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span>{prescriptionName || 'Attach doctor prescription or lab slip'}</span>
            </div>
            <input
              id="book-rx"
              type="file"
              accept="image/*"
              onChange={handlePrescriptionUpload}
              className="text-xs text-slate-600 file:mr-3 file:min-h-[38px] file:cursor-pointer file:rounded-lg file:border-0 file:bg-slate-900 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-white"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[48px] w-full items-center justify-center rounded-lg bg-[#0F766E] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
        >
          Generate 1-Hour Service Request
        </button>
      </form>
    </section>
  );
}
