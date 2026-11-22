import { UserRole } from '../types/vardaan';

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
  adminSetupRequired?: boolean;
  error?: string;
}

export async function fetchAuthStatusApi(): Promise<AuthStatusResponse | null> {
  try {
    const res = await fetch('/api/auth/status');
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

export async function claimAdminPasswordApi(
  phone: string,
  password: string
): Promise<PasswordAuthResponse> {
  const res = await fetch('/api/auth/admin/claim', {
    method: 'POST',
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
    adminSetupRequired: Boolean(data.adminSetupRequired),
    error: data.error,
  };
}

export async function changePasswordApi(
  currentPassword: string,
  newPassword: string,
  sessionToken: string
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch('/api/auth/change-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = (await res.json()) as { ok?: boolean; error?: string };
  return {
    ok: Boolean(res.ok && data.ok),
    error: data.error,
  };
}
