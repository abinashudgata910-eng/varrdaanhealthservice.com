import { ChangeEvent, FormEvent, useState } from 'react';
import {
  Check,
  Cloud,
  KeyRound,
  ShieldCheck,
  Upload,
  UserPlus,
} from 'lucide-react';
import {
  RegistrationPayload,
  UserRole,
  VardaanUser,
} from '../../types/vardaan';
import { compressImageFileToDataUrl } from '../../utils/imageCompressor';
import {
  generateSixDigitOtp,
  initialApprovalStatusForRole,
  isValidIndianMobile,
  normalizeIndianMobile,
  RegistrationValidationErrors,
  ROLE_LABELS,
  validateRegistrationPayload,
  verifyOtpCode,
} from '../../utils/vardaan';

interface OtpAuthPortalProps {
  initialRole: UserRole;
  users: VardaanUser[];
  firebaseEmail: string | null;
  onGoogleSync: () => Promise<void>;
  onLoginSuccess: (user: VardaanUser) => void;
  onRegisterUser: (user: VardaanUser) => Promise<void>;
}

const ROLES: UserRole[] = [
  'customer',
  'health_partner',
  'delivery_partner',
  'doctor',
  'admin',
];

export function OtpAuthPortal({
  initialRole,
  users,
  firebaseEmail,
  onGoogleSync,
  onLoginSuccess,
  onRegisterUser,
}: OtpAuthPortalProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>(initialRole);
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Mobile OTP state
  const [phoneInput, setPhoneInput] = useState('');
  const [sentOtp, setSentOtp] = useState<string | null>(null);
  const [enteredOtp, setEnteredOtp] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);
  const [authError, setAuthError] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);

  // Registration fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [drivingLicenseNumber, setDrivingLicenseNumber] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [documentPhotoName, setDocumentPhotoName] = useState('');
  const [documentPhotoDataUrl, setDocumentPhotoDataUrl] = useState('');
  const [regErrors, setRegErrors] = useState<RegistrationValidationErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const resetOtpFlow = () => {
    setSentOtp(null);
    setEnteredOtp('');
    setOtpVerified(false);
    setAuthError('');
    setRegErrors({});
  };

  const handleRoleSwitch = (role: UserRole) => {
    setSelectedRole(role);
    if (role === 'admin') {
      setMode('login');
    }
    resetOtpFlow();
  };

  const handleSendOtp = () => {
    setAuthError('');
    if (!isValidIndianMobile(phoneInput)) {
      setAuthError('Please enter a valid 10-digit Indian mobile number starting with 6–9.');
      return;
    }
    const cleanPhone = normalizeIndianMobile(phoneInput);
    if (mode === 'login') {
      const existing = users.find(
        (u) => u.phone === cleanPhone && u.role === selectedRole
      );
      if (!existing && selectedRole !== 'customer') {
        setAuthError(
          `No ${ROLE_LABELS[selectedRole]} account found for ${cleanPhone}. Switch to "New Registration" to apply or pick a demo account below.`
        );
        return;
      }
    }
    const code = generateSixDigitOtp();
    setSentOtp(code);
    setEnteredOtp('');
    setOtpVerified(false);
  };

  const handleVerifyOtp = async () => {
    setAuthError('');
    if (!sentOtp || !verifyOtpCode(sentOtp, enteredOtp)) {
      setAuthError('Invalid 6-digit OTP. Please check the code and try again.');
      return;
    }

    const cleanPhone = normalizeIndianMobile(phoneInput);
    setOtpVerified(true);

    if (mode === 'login') {
      const matched = users.find(
        (u) => u.phone === cleanPhone && u.role === selectedRole
      );
      if (matched) {
        onLoginSuccess(matched);
        return;
      }
      if (selectedRole === 'customer') {
        const now = Date.now();
        const quickCustomer: VardaanUser = {
          uid: `cust-${cleanPhone}`,
          role: 'customer',
          fullName: `Patient ${cleanPhone.slice(-4)}`,
          phone: cleanPhone,
          phoneVerified: true,
          email: firebaseEmail || '',
          approvalStatus: 'approved',
          createdAtMs: now,
          updatedAtMs: now,
        };
        await onRegisterUser(quickCustomer);
        onLoginSuccess(quickCustomer);
      }
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAuthError('');
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setDocumentPhotoName(file.name);
      setDocumentPhotoDataUrl(dataUrl);
      setRegErrors((prev) => ({ ...prev, documentPhoto: undefined }));
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to process uploaded photo.'
      );
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!otpVerified) {
      setAuthError('Please verify your mobile number with OTP before submitting registration.');
      return;
    }

    const cleanPhone = normalizeIndianMobile(phoneInput);
    const payload: RegistrationPayload = {
      role: selectedRole,
      fullName,
      phone: cleanPhone,
      email,
      registrationNumber,
      drivingLicenseNumber,
      specialization,
      documentPhotoName,
      documentPhotoDataUrl,
    };

    const validation = validateRegistrationPayload(payload);
    if (Object.keys(validation).length > 0) {
      setRegErrors(validation);
      return;
    }

    setSubmitting(true);
    try {
      const now = Date.now();
      const newUser: VardaanUser = {
        uid: `${selectedRole.slice(0, 4)}-${cleanPhone}-${String(now).slice(-4)}`,
        role: selectedRole,
        fullName: fullName.trim(),
        phone: cleanPhone,
        phoneVerified: true,
        email: email.trim() || firebaseEmail || '',
        approvalStatus: initialApprovalStatusForRole(selectedRole),
        registrationNumber:
          selectedRole === 'doctor' || selectedRole === 'health_partner'
            ? registrationNumber.trim()
            : undefined,
        drivingLicenseNumber:
          selectedRole === 'delivery_partner'
            ? drivingLicenseNumber.trim()
            : undefined,
        specialization: specialization.trim() || undefined,
        documentPhotoName: documentPhotoName || undefined,
        documentPhotoDataUrl: documentPhotoDataUrl || undefined,
        createdAtMs: now,
        updatedAtMs: now,
      };
      await onRegisterUser(newUser);
      onLoginSuccess(newUser);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleConnect = async () => {
    setSyncBusy(true);
    setAuthError('');
    try {
      await onGoogleSync();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Google sign-in popup was closed or blocked. You can still verify using Mobile OTP below.'
      );
    } finally {
      setSyncBusy(false);
    }
  };

  const roleDemoAccounts = users.filter((u) => u.role === selectedRole);

  return (
    <section className="mx-auto max-w-[960px] px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold text-[#0F766E]">
            Mobile OTP Verification &amp; Credential Onboarding
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">
            Vardaan Health Role Portal
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Select your role, verify your mobile number via 6-digit OTP, and sign in or
            submit credentials for Admin approval.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGoogleConnect}
          disabled={syncBusy}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:border-[#0F766E] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Cloud className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
          <span>
            {firebaseEmail
              ? `Cloud Synced (${firebaseEmail})`
              : syncBusy
                ? 'Connecting...'
                : 'Connect Google Cloud Sync'}
          </span>
        </button>
      </div>

      {/* Role Selector */}
      <div
        role="tablist"
        aria-label="Choose Vardaan Health account role"
        className="mt-6 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1.5 sm:grid-cols-5"
      >
        {ROLES.map((role) => {
          const active = selectedRole === role;
          return (
            <button
              key={role}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleRoleSwitch(role)}
              className={`min-h-[44px] rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#0F766E] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-white/80 hover:text-slate-950'
              }`}
            >
              {ROLE_LABELS[role]}
            </button>
          );
        })}
      </div>

      {/* Auth Card */}
      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h2 className="text-xl font-bold text-slate-950">
              {ROLE_LABELS[selectedRole]}{' '}
              {mode === 'login' ? 'Mobile OTP Login' : 'Registration'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {selectedRole === 'doctor' &&
                'Requires Mobile OTP + Medical Registration No. + Certificate Photo. Approved by Admin.'}
              {selectedRole === 'health_partner' &&
                'Requires Mobile OTP + Clinical/Nursing Registration No. + Certificate Photo. Approved by Admin.'}
              {selectedRole === 'delivery_partner' &&
                'Requires Mobile OTP + Driving License No. + License Photo. Approved by Admin.'}
              {selectedRole === 'customer' &&
                'Verify your 10-digit Indian mobile number via OTP to book and track 1-hour care.'}
              {selectedRole === 'admin' &&
                'Authorized Vardaan Health administrator login for partner verification, dispatch, and termination.'}
            </p>
          </div>

          {selectedRole !== 'admin' && (
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  resetOtpFlow();
                }}
                className={`min-h-[38px] rounded-md px-3.5 text-xs font-semibold cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                OTP Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  resetOtpFlow();
                }}
                className={`min-h-[38px] rounded-md px-3.5 text-xs font-semibold cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                New Registration
              </button>
            </div>
          )}
        </div>

        {/* Step 1: Mobile Number + OTP Verification */}
        <div className="mt-6 space-y-4">
          <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-8">
              <label
                htmlFor="otp-mobile-input"
                className="block text-xs font-semibold text-slate-800"
              >
                Indian Mobile Number (10 digits) *
              </label>
              <div className="mt-1.5 flex">
                <span className="inline-flex min-h-[44px] items-center rounded-l-lg border border-r-0 border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-600">
                  +91
                </span>
                <input
                  id="otp-mobile-input"
                  type="tel"
                  inputMode="numeric"
                  maxLength={14}
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    setOtpVerified(false);
                  }}
                  placeholder="9861312048"
                  className="min-h-[44px] w-full rounded-r-lg border border-slate-200 bg-white px-3.5 font-mono text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </div>

            <div className="sm:col-span-4">
              <button
                type="button"
                onClick={handleSendOtp}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#115E59] cursor-pointer"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>{sentOtp ? 'Resend OTP' : 'Send Mobile OTP'}</span>
              </button>
            </div>
          </div>

          {/* OTP Entry Box */}
          {sentOtp && !otpVerified && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-teal-900">
                  6-Digit Mobile OTP Sent to +91 {normalizeIndianMobile(phoneInput)}
                </p>
                <p className="font-mono text-xs font-semibold text-[#0F766E] tabular-nums">
                  Verification OTP: <span data-testid="generated-otp">{sentOtp}</span>
                </p>
              </div>
              <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                <div className="flex-1">
                  <label htmlFor="otp-code-input" className="sr-only">
                    Enter 6-digit OTP
                  </label>
                  <input
                    id="otp-code-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={enteredOtp}
                    onChange={(e) => setEnteredOtp(e.target.value)}
                    placeholder="Enter 6-digit OTP"
                    className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm tracking-widest text-slate-950 focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {mode === 'login' ? 'Verify OTP & Sign In' : 'Verify Mobile OTP'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {otpVerified && mode === 'register' && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Mobile +91 {normalizeIndianMobile(phoneInput)} verified via OTP. Complete
                your registration details below.
              </span>
            </div>
          )}

          {authError && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {authError}
            </p>
          )}
        </div>

        {/* Step 2: Registration Credentials Form */}
        {mode === 'register' && selectedRole !== 'admin' && (
          <form
            onSubmit={handleRegisterSubmit}
            noValidate
            className="mt-7 space-y-5 border-t border-slate-200 pt-6"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="reg-fullname"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Full Name *
                </label>
                <input
                  id="reg-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={
                    selectedRole === 'doctor'
                      ? 'Dr. Ananya Senapati'
                      : 'Full legal name'
                  }
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
                />
                {regErrors.fullName && (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    {regErrors.fullName}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Email Address (Optional)
                </label>
                <input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@vardaanhealthservice.com"
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </div>

            {/* Doctor & Health Partner: Registration No. + Certificate Photo */}
            {(selectedRole === 'doctor' || selectedRole === 'health_partner') && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-council-no"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    {selectedRole === 'doctor'
                      ? 'Medical Registration Number (NMC / SMC) *'
                      : 'Clinical / Nursing / Paramedical Registration No. *'}
                  </label>
                  <input
                    id="reg-council-no"
                    type="text"
                    value={registrationNumber}
                    onChange={(e) => setRegistrationNumber(e.target.value)}
                    placeholder={
                      selectedRole === 'doctor' ? 'e.g., NMC-OD-44921' : 'e.g., INC-OD-77821'
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 font-mono text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
                  />
                  {regErrors.registrationNumber && (
                    <p role="alert" className="mt-1 text-xs text-red-700">
                      {regErrors.registrationNumber}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reg-spec"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Specialization / Service Qualification
                  </label>
                  <input
                    id="reg-spec"
                    type="text"
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    placeholder={
                      selectedRole === 'doctor'
                        ? 'e.g., MD Internal Medicine / Home ICU'
                        : 'e.g., ICU Nurse / Phlebotomist / IV Care'
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Delivery Partner: Driving License No. */}
            {selectedRole === 'delivery_partner' && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-dl-no"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Driving License Number *
                  </label>
                  <input
                    id="reg-dl-no"
                    type="text"
                    value={drivingLicenseNumber}
                    onChange={(e) => setDrivingLicenseNumber(e.target.value)}
                    placeholder="e.g., OD02-20210045912"
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 font-mono text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
                  />
                  {regErrors.drivingLicenseNumber && (
                    <p role="alert" className="mt-1 text-xs text-red-700">
                      {regErrors.drivingLicenseNumber}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reg-vehicle"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Vehicle &amp; Cold-Chain Kit Note
                  </label>
                  <input
                    id="reg-vehicle"
                    type="text"
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    placeholder="e.g., Two-Wheeler with Insulated Medicine Box"
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Mandatory Document Photo Upload for Doctor, Health Partner & Delivery Partner */}
            {selectedRole !== 'customer' && (
              <div>
                <label
                  htmlFor="reg-doc-photo"
                  className="block text-xs font-semibold text-slate-800"
                >
                  {selectedRole === 'delivery_partner'
                    ? 'Photo of Driving License *'
                    : 'Photo of Registration Certificate *'}
                </label>
                <div className="mt-1.5 flex flex-col gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <Upload className="h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />
                    <div className="text-xs">
                      <p className="font-semibold text-slate-800">
                        {documentPhotoName || 'Upload JPG, PNG, or SVG photo'}
                      </p>
                      <p className="text-slate-500">
                        Inspected by Vardaan Health Admin before approval.
                      </p>
                    </div>
                  </div>
                  <input
                    id="reg-doc-photo"
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="text-xs text-slate-600 file:mr-3 file:min-h-[38px] file:cursor-pointer file:rounded-lg file:border-0 file:bg-slate-900 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-white"
                  />
                </div>
                {documentPhotoDataUrl && (
                  <img
                    src={documentPhotoDataUrl}
                    alt="Uploaded verification document preview"
                    className="mt-3 max-h-40 rounded-lg border border-slate-200 object-contain"
                  />
                )}
                {regErrors.documentPhoto && (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    {regErrors.documentPhoto}
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-6 py-3 text-sm font-semibold text-white hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>
                {selectedRole === 'customer'
                  ? 'Complete Customer Registration'
                  : `Submit ${ROLE_LABELS[selectedRole]} Registration for Admin Approval`}
              </span>
            </button>
          </form>
        )}

        {/* Quick-Fill Registered Demo Accounts for the Selected Role */}
        {mode === 'login' && roleDemoAccounts.length > 0 && (
          <div className="mt-7 border-t border-slate-200 pt-5">
            <p className="text-xs font-semibold text-slate-500">
              Registered {ROLE_LABELS[selectedRole]} Accounts (click to pre-fill mobile for OTP login)
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {roleDemoAccounts.map((acc) => (
                <button
                  key={acc.uid}
                  type="button"
                  onClick={() => {
                    setPhoneInput(acc.phone);
                    setAuthError('');
                    const code = generateSixDigitOtp();
                    setSentOtp(code);
                    setEnteredOtp('');
                    setOtpVerified(false);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 hover:border-[#0F766E] hover:bg-white cursor-pointer"
                >
                  <span className="font-semibold">{acc.fullName}</span>
                  <span className="font-mono text-slate-500">{acc.phone}</span>
                  <span
                    className={`font-semibold ${
                      acc.approvalStatus === 'approved'
                        ? 'text-emerald-700'
                        : acc.approvalStatus === 'pending'
                          ? 'text-amber-700'
                          : 'text-red-700'
                    }`}
                  >
                    &middot; {acc.approvalStatus}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
