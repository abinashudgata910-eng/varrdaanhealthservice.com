import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  QrCode,
  Radio,
  Stethoscope,
  Upload,
} from 'lucide-react';
import {
  DoctorDepartment,
  PaymentMethod,
  PaymentSettlementRecord,
  ServiceBookingPayload,
  ServiceRequestRecord,
  ServiceType,
  VardaanUser,
} from '../../types/vardaan';
import {
  getDepartmentLabel,
  getEligibleBroadcastRecipients,
  MEDICAL_DEPARTMENTS,
} from '../../utils/dispatchRouting';
import { compressImageFileToDataUrl } from '../../utils/imageCompressor';
import {
  buildGoogleMapsPinUrl,
  isValidCoordinatePair,
  SelectedMapLocation,
} from '../../utils/mapsHelpers';
import {
  formatInr,
  generateSettlementId,
  sanitizeUtr,
  validateSettlementInput,
  VARDAAN_UPI,
} from '../../utils/settlements';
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
import { PublicDirectorySummary } from '../../utils/stateSyncClient';
import { UpiQrPaymentCard } from './UpiQrPaymentCard';
import { VardaanLocationMapPicker } from './VardaanLocationMapPicker';

interface ServiceBookingViewProps {
  initialService: ServiceType;
  initialMapLocation?: SelectedMapLocation | null;
  currentUser: VardaanUser | null;
  users?: VardaanUser[];
  publicSummary?: PublicDirectorySummary | null;
  onCreateRequest: (record: ServiceRequestRecord) => Promise<void>;
  onCreateSettlement?: (record: PaymentSettlementRecord) => Promise<void>;
  onGoToPortal: () => void;
}

export function ServiceBookingView({
  initialService,
  initialMapLocation,
  currentUser,
  users = [],
  publicSummary = null,
  onCreateRequest,
  onCreateSettlement,
  onGoToPortal,
}: ServiceBookingViewProps) {
  const [serviceType, setServiceType] = useState<ServiceType>(initialService);
  const [doctorDepartment, setDoctorDepartment] =
    useState<DoctorDepartment>('gynecology');
  const [customerName, setCustomerName] = useState(currentUser?.fullName || '');
  const [customerPhone, setCustomerPhone] = useState(currentUser?.phone || '');
  const [address, setAddress] = useState(initialMapLocation?.formattedAddress || '');
  const [pincode, setPincode] = useState(initialMapLocation?.pincode || '');
  const [pinnedCoords, setPinnedCoords] = useState<{ lat: number; lng: number } | null>(() =>
    initialMapLocation && isValidCoordinatePair(initialMapLocation.lat, initialMapLocation.lng)
      ? { lat: initialMapLocation.lat, lng: initialMapLocation.lng }
      : null
  );
  const [notes, setNotes] = useState('');
  const [prescriptionName, setPrescriptionName] = useState('');
  const [prescriptionPhotoDataUrl, setPrescriptionPhotoDataUrl] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('online_upi');
  const [upiAmountInput, setUpiAmountInput] = useState('');
  const [upiUtrInput, setUpiUtrInput] = useState('');
  const [upiReceiptName, setUpiReceiptName] = useState('');
  const [upiReceiptDataUrl, setUpiReceiptDataUrl] = useState('');
  const [upiError, setUpiError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [errors, setErrors] = useState<BookingValidationErrors>({});
  const [createdRecord, setCreatedRecord] = useState<ServiceRequestRecord | null>(null);
  const [createdSettlement, setCreatedSettlement] =
    useState<PaymentSettlementRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeDoctorsInSelectedDept =
    publicSummary?.approvedDoctorsByDepartment?.[doctorDepartment] ??
    getEligibleBroadcastRecipients(
      { serviceType: 'doctor_consultation', doctorDepartment },
      users
    ).length;

  const activeDeliveryPartnerCount =
    publicSummary?.approvedByRole?.delivery_partner ??
    getEligibleBroadcastRecipients({ serviceType: 'medicine_delivery' }, users)
      .length;

  const activeHealthPartnerCount =
    publicSummary?.approvedByRole?.health_partner ??
    getEligibleBroadcastRecipients({ serviceType: 'home_treatment' }, users)
      .length;

  useEffect(() => {
    if (!initialMapLocation) return;
    if (initialMapLocation.formattedAddress) {
      setAddress(initialMapLocation.formattedAddress);
    }
    if (initialMapLocation.pincode) {
      setPincode(initialMapLocation.pincode);
    }
    if (isValidCoordinatePair(initialMapLocation.lat, initialMapLocation.lng)) {
      setPinnedCoords({ lat: initialMapLocation.lat, lng: initialMapLocation.lng });
    }
  }, [initialMapLocation]);

  const handleMapLocationSelect = useCallback((loc: SelectedMapLocation) => {
    if (loc.formattedAddress) {
      setAddress(loc.formattedAddress);
    }
    if (loc.pincode) {
      setPincode(loc.pincode);
    }
    if (isValidCoordinatePair(loc.lat, loc.lng)) {
      setPinnedCoords({ lat: loc.lat, lng: loc.lng });
    }
    setErrors((prev) => ({ ...prev, address: undefined, pincode: undefined }));
  }, []);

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

  const handleUpiReceiptUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setUpiReceiptName(file.name);
      setUpiReceiptDataUrl(dataUrl);
    } catch {
      // ignore invalid image
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const payload: ServiceBookingPayload = {
      serviceType,
      doctorDepartment:
        serviceType === 'doctor_consultation' ? doctorDepartment : undefined,
      customerName,
      customerPhone,
      address,
      pincode,
      notes,
      paymentMethod,
      prescriptionPhotoDataUrl,
    };
    const validation = validateServiceBooking(payload);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }

    const hasPartialUpiProof =
      paymentMethod === 'online_upi' &&
      (upiAmountInput.trim() !== '' || upiUtrInput.trim() !== '');

    if (hasPartialUpiProof) {
      const upiCheck = validateSettlementInput({
        amountInr: upiAmountInput,
        utrNumber: upiUtrInput,
      });
      if (upiCheck.amountInr || upiCheck.utrNumber) {
        setUpiError(upiCheck.amountInr || upiCheck.utrNumber || 'Check UPI payment details.');
        return;
      }
    }

    setErrors({});
    setUpiError('');
    setSubmitError('');
    setSubmitting(true);
    try {
      const now = Date.now();
      const normalizedPhone = normalizeIndianMobile(customerPhone);
      const chosenDept =
        serviceType === 'doctor_consultation' ? doctorDepartment : undefined;
      const broadcastTargetText =
        serviceType === 'medicine_delivery'
          ? 'Broadcasted to all approved Delivery Partners.'
          : serviceType === 'doctor_consultation'
            ? `Broadcasted to all approved ${getDepartmentLabel(chosenDept)} doctors.`
            : 'Broadcasted to all approved Health Partners.';

      const customerUid = currentUser?.uid || `cust-${normalizedPhone}`;
      const record: ServiceRequestRecord = {
        requestId: generateRequestId(),
        customerId: customerUid,
        customerName: customerName.trim(),
        customerPhone: normalizedPhone,
        serviceType,
        doctorDepartment: chosenDept,
        address: address.trim(),
        pincode: pincode.trim(),
        latitude: pinnedCoords?.lat,
        longitude: pinnedCoords?.lng,
        notes: notes.trim(),
        paymentMethod,
        prescriptionPhotoDataUrl: prescriptionPhotoDataUrl || undefined,
        status: 'requested',
        assignedPartnerId: '',
        assignedPartnerName: '',
        assignedPartnerRole: '',
        assignedDoctorId: '',
        assignedDoctorName: '',
        activityLog: [
          {
            timestampMs: now,
            actorUid: customerUid,
            actorName: customerName.trim(),
            actorRole: 'customer',
            action: 'created',
            status: 'requested',
            note: broadcastTargetText,
          },
        ],
        slaMinutes: 60,
        createdAtMs: now,
        updatedAtMs: now,
      };
      await onCreateRequest(record);

      let linkedSettlement: PaymentSettlementRecord | null = null;
      if (hasPartialUpiProof && onCreateSettlement) {
        linkedSettlement = {
          settlementId: generateSettlementId(now),
          settlementType: 'customer_online_upi',
          requestId: record.requestId,
          submittedByUid: record.customerId,
          submittedByName: record.customerName,
          submittedByPhone: record.customerPhone,
          submittedByRole: 'customer',
          amountInr: Math.round(Number(upiAmountInput) * 100) / 100,
          utrNumber: sanitizeUtr(upiUtrInput),
          upiIdPaidTo: VARDAAN_UPI.upiId,
          notes: `Online UPI payment submitted with 1-hour booking (${getServiceLabel(record.serviceType)}).`,
          receiptPhotoName: upiReceiptName || undefined,
          receiptPhotoDataUrl: upiReceiptDataUrl || undefined,
          status: 'pending_verification',
          createdAtMs: now,
          updatedAtMs: now,
        };
        await onCreateSettlement(linkedSettlement);
      }

      setCreatedSettlement(linkedSettlement);
      setCreatedRecord(record);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Unable to submit your 1-hour request right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (createdRecord) {
    const hasCoords = isValidCoordinatePair(
      createdRecord.latitude,
      createdRecord.longitude
    );
    const mapPinUrl =
      hasCoords &&
      typeof createdRecord.latitude === 'number' &&
      typeof createdRecord.longitude === 'number'
        ? buildGoogleMapsPinUrl(createdRecord.latitude, createdRecord.longitude)
        : '';

    const waText = [
      `Namaste Vardaan Health! Urgent 1-Hour Care Request: ${createdRecord.requestId}`,
      `Service: ${getServiceLabel(createdRecord.serviceType)}`,
      createdRecord.doctorDepartment
        ? `Department: ${getDepartmentLabel(createdRecord.doctorDepartment)}`
        : '',
      `Patient: ${createdRecord.customerName}`,
      `Phone: +91 ${createdRecord.customerPhone}`,
      `Address: ${createdRecord.address} - ${createdRecord.pincode}`,
      `Payment Mode: ${
        createdRecord.paymentMethod === 'online_upi'
          ? `Online UPI (${VARDAAN_UPI.upiId})`
          : 'Cash on Delivery (COD)'
      }`,
      createdSettlement
        ? `UPI Payment Submitted: ${formatInr(createdSettlement.amountInr)} · UTR ${createdSettlement.utrNumber}`
        : '',
      mapPinUrl ? `Google Maps Pin: ${mapPinUrl}` : '',
      createdRecord.notes ? `Notes: ${createdRecord.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const confirmationBroadcastLabel =
      createdRecord.serviceType === 'medicine_delivery'
        ? 'Broadcasted to all approved Delivery Partners'
        : createdRecord.serviceType === 'doctor_consultation'
          ? `Broadcasted to all approved ${getDepartmentLabel(createdRecord.doctorDepartment)} doctors`
          : 'Broadcasted to all approved Health Partners';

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
                {getServiceLabel(createdRecord.serviceType)}
                {createdRecord.doctorDepartment
                  ? ` (${getDepartmentLabel(createdRecord.doctorDepartment)})`
                  : ''}{' '}
                Confirmed
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                {confirmationBroadcastLabel}. The first specialist to accept locks your
                request exclusively while Vardaan Admin monitors every step within 1 hour.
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
              <dt className="text-xs text-slate-500">Live Broadcast Routing</dt>
              <dd className="mt-0.5 font-semibold text-[#0F766E]">
                {confirmationBroadcastLabel}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-slate-500">Home Address</dt>
              <dd className="mt-0.5 font-medium text-slate-800">
                {createdRecord.address} &ndash; {createdRecord.pincode}
              </dd>
              {mapPinUrl && (
                <a
                  href={mapPinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open Pinned Location in Google Maps</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-slate-500">Payment Mode</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {createdRecord.paymentMethod === 'online_upi'
                  ? `Online UPI Payment (${VARDAAN_UPI.upiId})`
                  : 'Cash on Delivery (COD) — Pay partner at doorstep'}
              </dd>
              {createdSettlement && (
                <p className="mt-1 text-xs font-medium text-emerald-700">
                  Payment proof logged: {formatInr(createdSettlement.amountInr)} &middot; UTR{' '}
                  <span className="font-mono">{createdSettlement.utrNumber}</span> (Pending Admin verification)
                </p>
              )}
            </div>
          </dl>

          {createdRecord.paymentMethod === 'online_upi' && !createdSettlement && (
            <div className="mt-6">
              <UpiQrPaymentCard
                mode="customer"
                compact
                note={`Booking ${createdRecord.requestId}`}
              />
            </div>
          )}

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
                setCreatedSettlement(null);
                setNotes('');
                setUpiAmountInput('');
                setUpiUtrInput('');
                setUpiReceiptName('');
                setUpiReceiptDataUrl('');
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
        {/* 5 Service Options */}
        <div>
          <p className="text-xs font-semibold text-slate-800">Select Healthcare Service *</p>
          <div
            role="group"
            aria-label="Select Vardaan Health service"
            className="mt-2.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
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

        {/* Departmental Doctor Routing Selector */}
        {serviceType === 'doctor_consultation' && (
          <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4 sm:p-5">
            <label
              htmlFor="book-doctor-department"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-900"
            >
              <Stethoscope className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
              <span>Select Specialist Medical Department *</span>
            </label>
            <select
              id="book-doctor-department"
              value={doctorDepartment}
              onChange={(e) => setDoctorDepartment(e.target.value as DoctorDepartment)}
              className="mt-2 min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-950 focus:border-[#0F766E] focus:outline-none"
            >
              {MEDICAL_DEPARTMENTS.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.label}
                </option>
              ))}
            </select>
            {errors.doctorDepartment && (
              <p role="alert" className="mt-1 text-xs text-red-700">
                {errors.doctorDepartment}
              </p>
            )}
            <p className="mt-2 text-xs text-slate-700">
              Your consultation request will broadcast immediately to all approved{' '}
              <strong>{getDepartmentLabel(doctorDepartment)}</strong> doctors (
              {activeDoctorsInSelectedDept} currently active). Once one doctor accepts, it
              locks exclusively to them.
            </p>
          </div>
        )}

        {serviceType !== 'doctor_consultation' && (
          <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
            <Radio className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
            <span>
              <strong>Instant Broadcast Dispatch:</strong> This request will alert all approved{' '}
              {serviceType === 'medicine_delivery'
                ? `Delivery Partners (${activeDeliveryPartnerCount} active)`
                : `Health Partners (${activeHealthPartnerCount} active)`}
              . Once the first partner accepts, the request and all follow-up footprints lock
              exclusively to them and Admin.
            </span>
          </div>
        )}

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

        {/* Interactive Google Maps Doorstep Pin & Autocomplete */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-[#0F766E]">
            <MapPin className="h-4 w-4" aria-hidden="true" />
            <span>Pin Doorstep Location on Google Maps (Auto-fills Address &amp; PIN)</span>
          </div>
          <VardaanLocationMapPicker
            compact
            initialLocation={initialMapLocation}
            onLocationSelect={handleMapLocationSelect}
          />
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

        {/* Payment Mode: Official Union Bank UPI QR or Cash on Delivery */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
          <div>
            <p className="text-xs font-semibold text-slate-800">
              Select Payment Method *
            </p>
            <div
              role="group"
              aria-label="Select payment method"
              className="mt-2.5 grid gap-3 sm:grid-cols-2"
            >
              <button
                type="button"
                onClick={() => {
                  setPaymentMethod('online_upi');
                  setUpiError('');
                }}
                aria-pressed={paymentMethod === 'online_upi'}
                className={`flex min-h-[64px] items-center gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                  paymentMethod === 'online_upi'
                    ? 'border-[#0F766E] bg-teal-50/70 text-slate-950'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                }`}
              >
                <QrCode className="h-5 w-5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                <div>
                  <span className="block text-sm font-bold">
                    Online UPI Payment (Scan QR)
                  </span>
                  <span className="block text-xs text-slate-500">
                    Union Bank of India · {VARDAAN_UPI.upiId}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPaymentMethod('cod');
                  setUpiError('');
                }}
                aria-pressed={paymentMethod === 'cod'}
                className={`flex min-h-[64px] items-center gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                  paymentMethod === 'cod'
                    ? 'border-[#0F766E] bg-teal-50/70 text-slate-950'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                }`}
              >
                <Banknote className="h-5 w-5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                <div>
                  <span className="block text-sm font-bold">
                    Cash on Delivery (COD)
                  </span>
                  <span className="block text-xs text-slate-500">
                    Pay Health or Delivery Partner at doorstep
                  </span>
                </div>
              </button>
            </div>
          </div>

          {paymentMethod === 'online_upi' && (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <UpiQrPaymentCard
                  mode="customer"
                  compact
                  amountInr={
                    Number.isFinite(Number(upiAmountInput)) && Number(upiAmountInput) > 0
                      ? Number(upiAmountInput)
                      : undefined
                  }
                  note={`Vardaan ${getServiceLabel(serviceType)}`}
                />
              </div>

              <div className="flex flex-col space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-6">
                <div>
                  <p className="text-sm font-bold text-slate-950">
                    Paid Online Now? Share UPI Reference (Optional)
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Scan &amp; pay now and enter your UTR below, or complete payment later from your Customer Portal.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="book-upi-amount"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Amount Paid (₹)
                  </label>
                  <input
                    id="book-upi-amount"
                    type="number"
                    inputMode="decimal"
                    min="1"
                    max="500000"
                    step="any"
                    value={upiAmountInput}
                    onChange={(e) => setUpiAmountInput(e.target.value)}
                    placeholder="e.g., 599"
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-200 px-3 font-mono text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="book-upi-utr"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    12-Digit UPI UTR / Reference ID
                  </label>
                  <input
                    id="book-upi-utr"
                    type="text"
                    value={upiUtrInput}
                    onChange={(e) => setUpiUtrInput(e.target.value)}
                    placeholder="e.g., 432910884721"
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-200 px-3 font-mono text-sm uppercase placeholder:normal-case text-slate-950 focus:border-[#0F766E] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="book-upi-receipt"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    UPI Receipt Screenshot (Optional)
                  </label>
                  <input
                    id="book-upi-receipt"
                    type="file"
                    accept="image/*"
                    onChange={handleUpiReceiptUpload}
                    className="mt-1 block w-full text-xs text-slate-600 file:mr-2.5 file:min-h-[36px] file:cursor-pointer file:rounded-md file:border-0 file:bg-slate-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                  />
                  {upiReceiptName && (
                    <p className="mt-1 text-[11px] font-medium text-emerald-700">
                      Attached: {upiReceiptName}
                    </p>
                  )}
                </div>

                {upiError && (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {upiError}
                  </p>
                )}

                <div className="mt-auto rounded-lg border border-teal-100 bg-teal-50/60 p-3 text-xs leading-relaxed text-slate-700">
                  <strong className="font-semibold text-slate-900">
                    Verified by Vardaan Health Admin:
                  </strong>{' '}
                  Payments to <span className="font-mono">{VARDAAN_UPI.upiId}</span> are
                  matched directly with Union Bank of India and linked to your 1-hour service ID.
                </div>
              </div>
            </div>
          )}
        </div>

        {submitError && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
          >
            {submitError}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[48px] w-full items-center justify-center rounded-lg bg-[#0F766E] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
        >
          {submitting ? 'Broadcasting 1-Hour Request...' : 'Generate 1-Hour Service Request'}
        </button>
      </form>
    </section>
  );
}
