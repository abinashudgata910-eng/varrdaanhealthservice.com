import {
  ApprovalStatus,
  PaymentSettlementRecord,
  ServiceRequestRecord,
  SettlementStatus,
  UserRole,
  VardaanUser,
} from '../types/vardaan';

export interface PublicDirectorySummary {
  approvedByRole: Record<'delivery_partner' | 'health_partner' | 'doctor', number>;
  approvedDoctorsByDepartment: Record<string, number>;
}

export interface ServerSyncResponse {
  ok: boolean;
  authenticated: boolean;
  sessionRole: UserRole | null;
  users: VardaanUser[];
  requests: ServiceRequestRecord[];
  settlements: PaymentSettlementRecord[];
  publicSummary: PublicDirectorySummary;
  serverTimeMs: number;
}

function buildAuthHeaders(sessionToken: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }
  return headers;
}

export async function fetchSyncedStateApi(
  sessionToken: string | null
): Promise<ServerSyncResponse | null> {
  try {
    const headers: Record<string, string> = {};
    if (sessionToken) {
      headers.Authorization = `Bearer ${sessionToken}`;
    }
    const res = await fetch('/api/state/sync', {
      credentials: 'include',
      headers,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as ServerSyncResponse;
    return data && data.ok ? data : null;
  } catch {
    return null;
  }
}

export async function saveUserProfileApi(
  user: VardaanUser,
  sessionToken: string | null
): Promise<{ ok: boolean; user?: VardaanUser; error?: string }> {
  try {
    const res = await fetch('/api/users/profile', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
      body: JSON.stringify(user),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      user?: VardaanUser;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      user: data.user,
      error: data.error,
    };
  } catch {
    return { ok: false, error: 'Unable to reach server to save registration profile.' };
  }
}

export async function updatePartnerStatusApi(
  uid: string,
  status: ApprovalStatus,
  reason: string | undefined,
  sessionToken: string | null
): Promise<{ ok: boolean; user?: VardaanUser; error?: string }> {
  try {
    const res = await fetch(`/api/admin/users/${encodeURIComponent(uid)}/status`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
      body: JSON.stringify({ status, reason }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      user?: VardaanUser;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      user: data.user,
      error: data.error,
    };
  } catch {
    return { ok: false, error: 'Unable to reach server to update partner status.' };
  }
}

export async function createServiceRequestApi(
  record: ServiceRequestRecord
): Promise<{ ok: boolean; request?: ServiceRequestRecord; error?: string }> {
  try {
    const res = await fetch('/api/requests', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      request?: ServiceRequestRecord;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      request: data.request,
      error: data.error,
    };
  } catch {
    return { ok: false, error: 'Unable to reach server to create request.' };
  }
}

export async function acceptServiceRequestApi(
  requestId: string,
  sessionToken: string | null
): Promise<{ ok: boolean; request?: ServiceRequestRecord; error?: string }> {
  try {
    const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}/accept`, {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      request?: ServiceRequestRecord;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      request: data.request,
      error: data.error,
    };
  } catch {
    return { ok: false, error: 'Unable to reach server to accept request.' };
  }
}

export async function updateServiceRequestApi(
  requestId: string,
  patch: Partial<ServiceRequestRecord>,
  sessionToken: string | null
): Promise<{ ok: boolean; request?: ServiceRequestRecord; error?: string }> {
  try {
    const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
      body: JSON.stringify(patch),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      request?: ServiceRequestRecord;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      request: data.request,
      error: data.error,
    };
  } catch {
    return { ok: false, error: 'Unable to reach server to update request.' };
  }
}

export async function addRequestDocumentApi(
  requestId: string,
  payload: {
    category: 'report' | 'prescription' | 'medicine_bill';
    title: string;
    notes?: string;
    amountInr?: number | string;
    billNumber?: string;
    fileName?: string;
    fileDataUrl?: string;
  },
  sessionToken: string | null
): Promise<{ ok: boolean; request?: ServiceRequestRecord; error?: string }> {
  try {
    const res = await fetch(
      `/api/requests/${encodeURIComponent(requestId)}/documents`,
      {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
        body: JSON.stringify(payload),
      }
    );
    const data = (await res.json()) as {
      ok?: boolean;
      request?: ServiceRequestRecord;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      request: data.request,
      error: data.error,
    };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach server to attach medical record or bill.',
    };
  }
}

export async function createSettlementApi(
  record: PaymentSettlementRecord,
  sessionToken: string | null
): Promise<{ ok: boolean; settlement?: PaymentSettlementRecord; error?: string }> {
  try {
    const res = await fetch('/api/settlements', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
      body: JSON.stringify(record),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      settlement?: PaymentSettlementRecord;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      settlement: data.settlement,
      error: data.error,
    };
  } catch {
    return { ok: false, error: 'Unable to reach server to save settlement.' };
  }
}

export async function updateSettlementStatusApi(
  settlementId: string,
  status: SettlementStatus,
  adminNote: string | undefined,
  verifiedByName: string | undefined,
  sessionToken: string | null
): Promise<{ ok: boolean; settlement?: PaymentSettlementRecord; error?: string }> {
  try {
    const res = await fetch(
      `/api/admin/settlements/${encodeURIComponent(settlementId)}`,
      {
        method: 'PATCH',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
        body: JSON.stringify({ status, adminNote, verifiedByName }),
      }
    );
    const data = (await res.json()) as {
      ok?: boolean;
      settlement?: PaymentSettlementRecord;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      settlement: data.settlement,
      error: data.error,
    };
  } catch {
    return { ok: false, error: 'Unable to reach server to update settlement.' };
  }
}

export async function deleteSettlementApi(
  settlementId: string,
  sessionToken: string | null
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(
      `/api/admin/settlements/${encodeURIComponent(settlementId)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      }
    );
    const data = (await res.json()) as { ok?: boolean; error?: string };
    return { ok: Boolean(res.ok && data.ok), error: data.error };
  } catch {
    return { ok: false, error: 'Unable to reach server to delete settlement.' };
  }
}
