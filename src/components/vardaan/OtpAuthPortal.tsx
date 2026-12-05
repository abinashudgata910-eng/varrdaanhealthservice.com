import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  MessageCircle,
  ShieldCheck,
  Upload,
  UserPlus,
} from 'lucide-react';
import {
  DoctorDepartment,
  RegistrationPayload,
  UserRole,
  VardaanUser,
  WhatsAppLoginVerification,
} from '../../types/vardaan';
import {
  AuthStatusResponse,
  claimAdminPasswordApi,
  fetchAuthStatusApi,
  forgotPasswordWhatsAppApi,
  loginWithPasswordApi,
  registerPasswordApi,
} from '../../utils/authClient';
import { MEDICAL_DEPARTMENTS } from '../../utils/dispatchRouting';
import { compressImageFileToDataUrl } from '../../utils/imageCompressor';
import { evaluatePasswordStrength } from '../../utils/passwordStrength';
import {
  buildVardaanWhatsAppUrl,
  initialApprovalStatusForRole,
  isValidIndianMobile,
  normalizeIndianMobile,
  RegistrationValidationErrors,
  ROLE_LABELS,
  validateRegistrationPayload,
  VARDAAN_BRAND,
} from '../../utils/vardaan';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';

interface OtpAuthPortalProps {
  initialRole: UserRole;
  users: VardaanUser[];
  firebaseEmail: string | null;
  onGoogleSync: () => Promise<void>;
  onLoginSuccess: (
    user: VardaanUser,
    verification: WhatsAppLoginVerification
  ) => void;
  onRegisterUser: (user: VardaanUser, sessionToken?: string) => Promise<VardaanUser | void>;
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
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse>({
    adminPasswordConfigured: false,
    adminClaimed: false,
    adminRequiresSetup: true,
    adminPhone: '9861312048',
  });

  // Mobile number + strong password state
  const [phoneInput, setPhoneInput] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // General form / sync state
  const [authError, setAuthError] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Forgot Password via WhatsApp state
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');
  const [forgotNeedsManualSupport, setForgotNeedsManualSupport] = useState(false);

  // Registration fields
  const [fullName, setFullName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [drivingLicenseNumber, setDrivingLicenseNumber] = useState('');
  const [doctorDepartment, setDoctorDepartment] =
    useState<DoctorDepartment>('general_medicine');
  const [specialization, setSpecialization] = useState('');
  const [documentPhotoName, setDocumentPhotoName] = useState('');
  const [documentPhotoDataUrl, setDocumentPhotoDataUrl] = useState('');
  const [regErrors, setRegErrors] = useState<RegistrationValidationErrors>({});

  // Fetch Admin password bootstrap status from server
  useEffect(() => {
    let active = true;
    void fetchAuthStatusApi().then((status) => {
      if (!active || !status) return;
      setAuthStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const resetAuthFields = () => {
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setAuthError('');
    setRegErrors({});
    setShowForgotPassword(false);
    setForgotError('');
    setForgotSuccess('');
    setForgotNeedsManualSupport(false);
  };

  const handleRoleSwitch = (role: UserRole) => {
    setSelectedRole(role);
    if (role === 'admin') {
      setMode('login');
      if (!phoneInput) {
        setPhoneInput(authStatus.adminPhone);
      }
    }
    resetAuthFields();
  };

  const finishAuthenticatedLogin = async (
    cleanPhone: string,
    verification: WhatsAppLoginVerification,
    serverUser?: VardaanUser | null,
    authenticatedRole?: UserRole
  ) => {
    const targetRole: UserRole = authenticatedRole || serverUser?.role || selectedRole;

    const matched =
      (serverUser && serverUser.role === targetRole && serverUser.phone === cleanPhone
        ? serverUser
        : undefined) ||
      users.find((u) => u.phone === cleanPhone && u.role === targetRole);
    if (matched) {
      onLoginSuccess(
        {
          ...matched,
          phoneVerified: true,
          updatedAtMs: verification.verifiedAtMs,
        },
        verification
      );
      return;
    }

    if (targetRole === 'admin') {
      const adminUser =
        users.find((u) => u.role === 'admin') || {
          uid: `admin-${cleanPhone}`,
          role: 'admin',
          fullName: 'Vardaan Admin Desk',
          phone: cleanPhone,
          phoneVerified: true,
          email: firebaseEmail || 'vardaanhealthcare4@gmail.com',
          approvalStatus: 'approved',
          createdAtMs: verification.verifiedAtMs,
          updatedAtMs: verification.verifiedAtMs,
        };
      onLoginSuccess(adminUser, verification);
      return;
    }

    if (targetRole === 'customer') {
      const now = verification.verifiedAtMs;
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
      const saved = await onRegisterUser(quickCustomer, verification.sessionToken);
      onLoginSuccess(saved || quickCustomer, verification);
      return;
    }

    // Fallback for partner/doctor whose credentials verified on server on a brand-new device
    const now = verification.verifiedAtMs;
    const restoredPartner: VardaanUser = {
      uid: `${targetRole.slice(0, 4)}-${cleanPhone}`,
      role: targetRole,
      fullName: `${ROLE_LABELS[targetRole]} ${cleanPhone.slice(-4)}`,
      phone: cleanPhone,
      phoneVerified: true,
      email: firebaseEmail || '',
      approvalStatus: 'pending',
      createdAtMs: now,
      updatedAtMs: now,
    };
    onLoginSuccess(restoredPartner, verification);
  };

  // First-run Admin strong password setup / claim (locks permanently once claimed)
  const handleAdminClaimSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');

    const targetPhone = normalizeIndianMobile(phoneInput || authStatus.adminPhone);
    if (!isValidIndianMobile(targetPhone)) {
      setAuthError('Please enter a valid 10-digit Indian Admin mobile number.');
      return;
    }

    const strength = evaluatePasswordStrength(password, targetPhone);
    if (!strength.isValid) {
      setAuthError(
        strength.errors[0] ||
          'Please choose a strong password meeting all security criteria.'
      );
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('Confirm password does not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await claimAdminPasswordApi(targetPhone, password);
      if (!res.ok || !res.sessionToken) {
        setAuthError(res.error || 'Unable to set up Admin password.');
        const refreshed = await fetchAuthStatusApi();
        if (refreshed) setAuthStatus(refreshed);
        return;
      }

      setAuthStatus((prev) => ({
        ...prev,
        adminClaimed: true,
        adminRequiresSetup: false,
      }));

      await finishAuthenticatedLogin(
        res.phone || targetPhone,
        {
          sessionToken: res.sessionToken,
          verifiedPhone: res.phone || targetPhone,
          authMethod: 'password',
          verifiedAtMs: res.verifiedAtMs || Date.now(),
        },
        res.user
      );
    } catch {
      setAuthError('Unable to reach authentication server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Standard Strong Password Login
  const handlePasswordLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');

    if (!isValidIndianMobile(phoneInput)) {
      setAuthError(
        'Please enter a valid 10-digit Indian mobile number starting with 6–9.'
      );
      return;
    }
    if (!password) {
      setAuthError('Please enter your password.');
      return;
    }

    const cleanPhone = normalizeIndianMobile(phoneInput);
    setSubmitting(true);
    try {
      const res = await loginWithPasswordApi(selectedRole, cleanPhone, password);
      if (!res.ok || !res.sessionToken) {
        if (res.adminSetupRequired) {
          setAuthStatus((prev) => ({ ...prev, adminRequiresSetup: true }));
        }
        setAuthError(res.error || 'Invalid mobile number or password.');
        return;
      }

      await finishAuthenticatedLogin(
        res.phone || cleanPhone,
        {
          sessionToken: res.sessionToken,
          verifiedPhone: res.phone || cleanPhone,
          authMethod: 'password',
          verifiedAtMs: res.verifiedAtMs || Date.now(),
        },
        res.user,
        res.role
      );
    } catch {
      setAuthError('Unable to reach authentication server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Forgot Password -> Sends new strong temporary password directly to user's WhatsApp
  const handleForgotPasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotSuccess('');
    setForgotNeedsManualSupport(false);

    if (!isValidIndianMobile(phoneInput)) {
      setForgotError(
        'Please enter your registered 10-digit Indian WhatsApp mobile number starting with 6–9.'
      );
      return;
    }

    const cleanPhone = normalizeIndianMobile(phoneInput);
    setForgotBusy(true);
    try {
      const res = await forgotPasswordWhatsAppApi(selectedRole, cleanPhone);
      if (!res.ok) {
        if (res.configured === false) {
          setForgotNeedsManualSupport(true);
        }
        setForgotError(
          res.error || 'Unable to send password recovery message on WhatsApp.'
        );
        return;
      }
      setForgotSuccess(
        res.message ||
          `A new strong password has been sent directly to your WhatsApp (+91 ${cleanPhone}). Check WhatsApp and sign in now.`
      );
      setPassword('');
    } catch {
      setForgotError('Unable to reach password recovery service. Please try again.');
    } finally {
      setForgotBusy(false);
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

  // New Account Registration with Server-Side scrypt Strong Password
  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');

    if (!isValidIndianMobile(phoneInput)) {
      setAuthError(
        'Please enter a valid 10-digit Indian mobile number starting with 6–9.'
      );
      return;
    }

    const cleanPhone = normalizeIndianMobile(phoneInput);
    const pwdCheck = evaluatePasswordStrength(password, cleanPhone);
    if (!pwdCheck.isValid) {
      setAuthError(
        pwdCheck.errors[0] ||
          'Please create a strong password meeting all security rules.'
      );
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('Confirm password does not match.');
      return;
    }

    const payload: RegistrationPayload = {
      role: selectedRole,
      fullName,
      phone: cleanPhone,
      email: contactEmail,
      registrationNumber,
      drivingLicenseNumber,
      department: selectedRole === 'doctor' ? doctorDepartment : undefined,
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
      const regRes = await registerPasswordApi(selectedRole, cleanPhone, password);
      if (!regRes.ok || !regRes.sessionToken) {
        setAuthError(regRes.error || 'Unable to register strong password.');
        return;
      }

      const now = regRes.verifiedAtMs || Date.now();
      const newUser: VardaanUser = {
        uid: `${selectedRole.slice(0, 4)}-${cleanPhone}-${String(now).slice(-4)}`,
        role: selectedRole,
        fullName: fullName.trim(),
        phone: cleanPhone,
        phoneVerified: true,
        email: contactEmail.trim() || firebaseEmail || '',
        approvalStatus: initialApprovalStatusForRole(selectedRole),
        registrationNumber:
          selectedRole === 'doctor' || selectedRole === 'health_partner'
            ? registrationNumber.trim()
            : undefined,
        drivingLicenseNumber:
          selectedRole === 'delivery_partner'
            ? drivingLicenseNumber.trim()
            : undefined,
        department: selectedRole === 'doctor' ? doctorDepartment : undefined,
        specialization: specialization.trim() || undefined,
        documentPhotoName: documentPhotoName || undefined,
        documentPhotoDataUrl: documentPhotoDataUrl || undefined,
        createdAtMs: now,
        updatedAtMs: now,
      };

      const savedUser = await onRegisterUser(newUser, regRes.sessionToken);
      onLoginSuccess(savedUser || newUser, {
        sessionToken: regRes.sessionToken,
        verifiedPhone: cleanPhone,
        authMethod: 'password',
        verifiedAtMs: now,
      });
    } catch (err) {
      setAuthError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to reach authentication server. Please try again.'
      );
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
          : 'Google Cloud Sync popup was closed or blocked. You can still sign in using Strong Password below.'
      );
    } finally {
      setSyncBusy(false);
    }
  };

  const showAdminFirstRunSetup =
    selectedRole === 'admin' && mode === 'login' && authStatus.adminRequiresSetup;

  return (
    <section className="mx-auto max-w-[960px] px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold text-[#0F766E]">
            Strong Password Authentication · Firebase Firestore Sync
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">
            Vardaan Health Role Portal
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Sign in with your mobile number and strong password, or register
            verified partner credentials for Admin approval.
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
              {mode === 'login' ? 'Sign In' : 'Registration'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {selectedRole === 'doctor' &&
                'Requires Strong Password + Medical Registration No. + Certificate Photo. Approved by Admin.'}
              {selectedRole === 'health_partner' &&
                'Requires Strong Password + Clinical/Nursing Registration No. + Certificate Photo. Approved by Admin.'}
              {selectedRole === 'delivery_partner' &&
                'Requires Strong Password + Driving License No. + License Photo. Approved by Admin.'}
              {selectedRole === 'customer' &&
                'Sign in with your mobile number and strong password to book and track 1-hour home care.'}
              {selectedRole === 'admin' &&
                'Authorized Vardaan Health administrator authentication for partner verification, dispatch, and termination.'}
            </p>
          </div>

          {selectedRole !== 'admin' && (
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  resetAuthFields();
                }}
                className={`min-h-[38px] rounded-md px-3.5 text-xs font-semibold cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  resetAuthFields();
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

        {/* LOGIN MODE */}
        {mode === 'login' && (
          <div className="mt-5 space-y-5">
            {/* FIRST-RUN ADMIN PASSWORD SETUP / CLAIM FORM */}
            {showAdminFirstRunSetup && (
              <form
                onSubmit={handleAdminClaimSubmit}
                noValidate
                className="space-y-4 rounded-xl border border-teal-200 bg-teal-50/40 p-5"
              >
                <div>
                  <p className="text-xs font-semibold text-[#0F766E]">
                    First-Run Admin Security Setup
                  </p>
                  <h3 className="mt-1 text-base font-bold text-slate-950">
                    Create Your Strong Admin Password
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    No Admin password has been claimed yet. Choose a strong password
                    for Admin number +91 {authStatus.adminPhone} to lock Admin
                    access. Once claimed, this setup form permanently closes.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="admin-claim-phone"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Official Admin Mobile Number *
                  </label>
                  <div className="mt-1.5 flex">
                    <span className="inline-flex min-h-[44px] items-center rounded-l-lg border border-r-0 border-slate-200 bg-slate-100 px-3 font-mono text-sm text-slate-600">
                      +91
                    </span>
                    <input
                      id="admin-claim-phone"
                      type="tel"
                      inputMode="numeric"
                      maxLength={14}
                      value={phoneInput || authStatus.adminPhone}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      className="min-h-[44px] w-full rounded-r-lg border border-slate-200 bg-white px-3.5 font-mono text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="admin-claim-password"
                      className="block text-xs font-semibold text-slate-800"
                    >
                      New Strong Admin Password *
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        id="admin-claim-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min 10 chars, A–Z, a–z, 0–9, symbol"
                        className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white pl-3.5 pr-11 text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-claim-confirm"
                      className="block text-xs font-semibold text-slate-800"
                    >
                      Confirm Admin Password *
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        id="admin-claim-confirm"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter strong Admin password"
                        className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white pl-3.5 pr-11 text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword
                            ? 'Hide confirm password'
                            : 'Show confirm password'
                        }
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <PasswordStrengthMeter
                  password={password}
                  phone={phoneInput || authStatus.adminPhone}
                />

                {authError && (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {submitting
                      ? 'Securing Admin Account...'
                      : 'Claim Admin Password & Sign In'}
                  </span>
                </button>
              </form>
            )}

            {/* STANDARD STRONG PASSWORD LOGIN FORM */}
            {!showAdminFirstRunSetup && !showForgotPassword && (
              <form
                onSubmit={handlePasswordLoginSubmit}
                noValidate
                className="space-y-4"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="login-mobile-input"
                      className="block text-xs font-semibold text-slate-800"
                    >
                      Indian Mobile Number (10 digits) *
                    </label>
                    <div className="mt-1.5 flex">
                      <span className="inline-flex min-h-[44px] items-center rounded-l-lg border border-r-0 border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-600">
                        +91
                      </span>
                      <input
                        id="login-mobile-input"
                        type="tel"
                        inputMode="numeric"
                        maxLength={14}
                        value={phoneInput}
                        onChange={(e) => {
                          setPhoneInput(e.target.value);
                          setAuthError('');
                        }}
                        placeholder="Enter 10-digit mobile number"
                        className="min-h-[44px] w-full rounded-r-lg border border-slate-200 bg-white px-3.5 font-mono text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="login-password-input"
                        className="block text-xs font-semibold text-slate-800"
                      >
                        Strong Password *
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setShowForgotPassword(true);
                          setForgotError('');
                          setForgotSuccess('');
                          setForgotNeedsManualSupport(false);
                          setAuthError('');
                        }}
                        className="text-xs font-semibold text-[#0F766E] hover:underline cursor-pointer"
                      >
                        Forgot Password?
                      </button>
                    </div>
                    <div className="relative mt-1.5">
                      <input
                        id="login-password-input"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setAuthError('');
                        }}
                        placeholder="Enter your strong password"
                        className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white pl-3.5 pr-11 text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {authError && (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
                >
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {submitting
                      ? 'Verifying Credentials...'
                      : `Sign In to ${ROLE_LABELS[selectedRole]} Portal`}
                  </span>
                </button>

                <p className="text-center text-xs text-slate-500">
                  Already registered in the past? Sign in anytime with your registered 10-digit mobile number and password. Your account stays active on this device until you click Sign Out.
                </p>
              </form>
            )}

            {/* FORGOT PASSWORD -> DIRECT WHATSAPP DELIVERY PANEL */}
            {!showAdminFirstRunSetup && showForgotPassword && (
              <form
                onSubmit={handleForgotPasswordSubmit}
                noValidate
                className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Direct WhatsApp Password Recovery</span>
                    </div>
                    <h3 className="mt-1 text-base font-bold text-slate-950">
                      Send New {ROLE_LABELS[selectedRole]} Password to WhatsApp
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">
                      Enter your registered 10-digit mobile number. We will generate a new
                      strong temporary password and message it directly to your WhatsApp.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgotPassword(false);
                      setForgotError('');
                      setForgotSuccess('');
                      setForgotNeedsManualSupport(false);
                    }}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-950 underline cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="forgot-mobile-input"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Registered WhatsApp Mobile Number (10 digits) *
                  </label>
                  <div className="mt-1.5 flex">
                    <span className="inline-flex min-h-[44px] items-center rounded-l-lg border border-r-0 border-slate-200 bg-white px-3 font-mono text-sm text-slate-600">
                      +91
                    </span>
                    <input
                      id="forgot-mobile-input"
                      type="tel"
                      inputMode="numeric"
                      maxLength={14}
                      value={phoneInput}
                      onChange={(e) => {
                        setPhoneInput(e.target.value);
                        setForgotError('');
                      }}
                      placeholder="Enter registered 10-digit WhatsApp number"
                      className="min-h-[44px] w-full rounded-r-lg border border-slate-200 bg-white px-3.5 font-mono text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                </div>

                {forgotError && (
                  <div
                    role="alert"
                    className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950"
                  >
                    <p className="font-medium text-red-800">{forgotError}</p>
                    {forgotNeedsManualSupport && (
                      <a
                        href={buildVardaanWhatsAppUrl(
                          `Namaste Vardaan Health! I forgot my ${ROLE_LABELS[selectedRole]} account password for mobile +91 ${normalizeIndianMobile(phoneInput) || phoneInput}. Please send my password reset directly on WhatsApp.`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                      >
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                        <span>
                          Request Reset on Vardaan WhatsApp ({VARDAAN_BRAND.phoneDisplay})
                        </span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                )}

                {forgotSuccess && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-white p-3.5 text-xs font-medium text-emerald-900"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                      aria-hidden="true"
                    />
                    <div className="space-y-2">
                      <p>{forgotSuccess}</p>
                      <button
                        type="button"
                        onClick={() => setShowForgotPassword(false)}
                        className="inline-flex min-h-[36px] items-center rounded-md bg-[#0F766E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59] cursor-pointer"
                      >
                        Return to Sign In
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={forgotBusy}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-60 cursor-pointer"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {forgotBusy
                      ? 'Sending Password to WhatsApp...'
                      : 'Send New Password to My WhatsApp'}
                  </span>
                </button>
              </form>
            )}
          </div>
        )}

        {/* REGISTRATION MODE */}
        {mode === 'register' && selectedRole !== 'admin' && (
          <form
            onSubmit={handleRegisterSubmit}
            noValidate
            className="mt-6 space-y-5"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="reg-mobile-input"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Indian Mobile Number (10 digits) *
                </label>
                <div className="mt-1.5 flex">
                  <span className="inline-flex min-h-[44px] items-center rounded-l-lg border border-r-0 border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-600">
                    +91
                  </span>
                  <input
                    id="reg-mobile-input"
                    type="tel"
                    inputMode="numeric"
                    maxLength={14}
                    value={phoneInput}
                    onChange={(e) => {
                      setPhoneInput(e.target.value);
                      setAuthError('');
                    }}
                    placeholder="Enter 10-digit mobile number"
                    className="min-h-[44px] w-full rounded-r-lg border border-slate-200 bg-white px-3.5 font-mono text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              </div>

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
            </div>

            {/* Strong Password Creation + Live Strength Meter */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <Lock className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                <span>Create Strong Account Password</span>
              </div>

              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-password"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Strong Password *
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setAuthError('');
                      }}
                      placeholder="Min 10 chars, A–Z, a–z, 0–9, symbol"
                      className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white pl-3.5 pr-11 text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-confirm-password"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Confirm Strong Password *
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="reg-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        setAuthError('');
                      }}
                      placeholder="Re-enter your strong password"
                      className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white pl-3.5 pr-11 text-sm text-slate-950 focus:border-[#0F766E] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword
                          ? 'Hide confirm password'
                          : 'Show confirm password'
                      }
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {confirmPassword && confirmPassword !== password && (
                    <p role="alert" className="mt-1 text-xs text-red-700">
                      Passwords do not match.
                    </p>
                  )}
                </div>
              </div>

              <PasswordStrengthMeter password={password} phone={phoneInput} />
            </div>

            <div>
              <label
                htmlFor="reg-email"
                className="block text-xs font-semibold text-slate-800"
              >
                Contact Email (Optional — for invoices only)
              </label>
              <input
                id="reg-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="name@vardaanhealthservice.com"
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            {/* Doctor & Health Partner: Registration No. + Department + Qualification */}
            {(selectedRole === 'doctor' || selectedRole === 'health_partner') && (
              <div className="space-y-4">
                {selectedRole === 'doctor' && (
                  <div>
                    <label
                      htmlFor="reg-doctor-dept"
                      className="block text-xs font-semibold text-slate-800"
                    >
                      Medical Department (Used for Departmental Consultation Routing) *
                    </label>
                    <select
                      id="reg-doctor-dept"
                      value={doctorDepartment}
                      onChange={(e) =>
                        setDoctorDepartment(e.target.value as DoctorDepartment)
                      }
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
                    >
                      {MEDICAL_DEPARTMENTS.map((dept) => (
                        <option key={dept.id} value={dept.id}>
                          {dept.label}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Customer consultation requests for this department will broadcast instantly
                      to all approved doctors in the same department.
                    </p>
                  </div>
                )}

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
                        selectedRole === 'doctor'
                          ? 'e.g., NMC-OD-44921'
                          : 'e.g., INC-OD-77821'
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
                          ? 'e.g., MS Obstetrics & Gynecology / DM Endocrinology'
                          : 'e.g., ICU Nurse / Phlebotomist / IV Care'
                      }
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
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

            {authError && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-6 py-3 text-sm font-semibold text-white hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>
                {submitting
                  ? 'Creating Secured Account...'
                  : selectedRole === 'customer'
                    ? 'Complete Customer Registration'
                    : `Submit ${ROLE_LABELS[selectedRole]} Registration for Admin Approval`}
              </span>
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
