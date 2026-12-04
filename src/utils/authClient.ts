import { UserRole, VardaanUser } from '../types/vardaan';

export interface AuthStatusResponse {
  adminPasswordConfigured: boolean;
  adminClaimed: boolean;
  adminRequiresSetup: boolean;
  adminPhone: string;
}

export interface PasswordAuthResponse {
  ok: boolean;
  phone?: string;
  role?: UserRole;
  verifiedAtMs?: number;
  sessionToken?: string;
  user?: VardaanUser | null;
  adminSetupRequired?: boolean;
  error?: string;
}

export interface ActiveSessionResponse {
  authenticated: boolean;
  phone?: string;
  role?: UserRole;
  sessionToken?: string;
  user?: VardaanUser | null;
}

export interface ForgotPasswordWhatsAppResponse {
  ok: boolean;
  configured?: boolean;
  deliveredViaWhatsApp?: boolean;
  provider?: 'meta' | 'twilio';
  maskedPhone?: string;
  adminWhatsAppPhone?: string;
  retryAfterSec?: number;
  message?: string;
  error?: string;
}

export async function fetchAuthStatusApi(): Promise<AuthStatusResponse | null> {
  try {
    const res = await fetch('/api/auth/status', { credentials: 'include' });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<AuthStatusResponse>;
    return {
      adminPasswordConfigured: Boolean(data.adminPasswordConfigured),
      adminClaimed: Boolean(data.adminClaimed),
      adminRequiresSetup: Boolean(data.adminRequiresSetup),
      adminPhone: String(data.adminPhone || '9861312048'),
    };
  } catch {
    return null;
  }
}

export async function fetchActiveSessionApi(): Promise<ActiveSessionResponse | null> {
  try {
    const res = await fetch('/api/auth/session', { credentials: 'include' });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<ActiveSessionResponse>;
    return {
      authenticated: Boolean(data.authenticated),
      phone: data.phone,
      role: data.role,
      sessionToken: data.sessionToken,
      user: data.user ?? null,
    };
  } catch {
    return null;
  }
}

export async function logoutSessionApi(): Promise<boolean> {
  try {
    const res = await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function claimAdminPasswordApi(
  phone: string,
  password: string
): Promise<PasswordAuthResponse> {
  const res = await fetch('/api/auth/admin/claim', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, password }),
  });
  const data = (await res.json()) as Partial<PasswordAuthResponse>;
  return {
    ok: Boolean(res.ok && data.ok),
    phone: data.phone,
    role: data.role,
    verifiedAtMs: data.verifiedAtMs,
    sessionToken: data.sessionToken,
    user: data.user ?? null,
    error: data.error,
  };
}

export async function registerPasswordApi(
  role: UserRole,
  phone: string,
  password: string
): Promise<PasswordAuthResponse> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role, phone, password }),
  });
  const data = (await res.json()) as Partial<PasswordAuthResponse>;
  return {
    ok: Boolean(res.ok && data.ok),
    phone: data.phone,
    role: data.role,
    verifiedAtMs: data.verifiedAtMs,
    sessionToken: data.sessionToken,
    error: data.error,
  };
}

export async function loginWithPasswordApi(
  role: UserRole,
  phone: string,
  password: string
): Promise<PasswordAuthResponse> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role, phone, password }),
  });
  const data = (await res.json()) as Partial<PasswordAuthResponse>;
  return {
    ok: Boolean(res.ok && data.ok),
    phone: data.phone,
    role: data.role,
    verifiedAtMs: data.verifiedAtMs,
    sessionToken: data.sessionToken,
    user: data.user ?? null,
    adminSetupRequired: Boolean(data.adminSetupRequired),
    error: data.error,
  };
}

export async function forgotPasswordWhatsAppApi(
  role: UserRole,
  phone: string
): Promise<ForgotPasswordWhatsAppResponse> {
  const res = await fetch('/api/auth/forgot-password', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role, phone }),
  });
  const data = (await res.json()) as Partial<ForgotPasswordWhatsAppResponse>;
  return {
    ok: Boolean(res.ok && data.ok),
    configured: data.configured,
    deliveredViaWhatsApp: Boolean(data.deliveredViaWhatsApp),
    provider: data.provider,
    maskedPhone: data.maskedPhone,
    adminWhatsAppPhone: data.adminWhatsAppPhone,
    retryAfterSec: data.retryAfterSec,
    message: data.message,
    error: data.error,
  };
}

export async function changePasswordApi(
  currentPassword: string,
  newPassword: string,
  sessionToken: string
): Promise<{ ok: boolean; error?: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }
  const res = await fetch('/api/auth/change-password', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = (await res.json()) as { ok?: boolean; error?: string };
  return {
    ok: Boolean(res.ok && data.ok),
    error: data.error,
  };
}
