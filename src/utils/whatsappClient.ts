export interface WhatsAppNotifyPayload {
  eventType:
    | 'booking_created'
    | 'partner_registered'
    | 'partner_status_changed'
    | 'request_status_changed'
    | 'request_broadcast_partner';
  toPhone: string;
  toPhones?: string[];
  requestId?: string;
  customerName?: string;
  serviceLabel?: string;
  departmentLabel?: string;
  address?: string;
  pincode?: string;
  partnerName?: string;
  doctorName?: string;
  roleLabel?: string;
  credentialId?: string;
  approvalStatus?: 'approved' | 'rejected' | 'terminated';
  status?: string;
  reason?: string;
}

export async function sendWhatsAppNotificationApi(
  payload: WhatsAppNotifyPayload,
  sessionToken?: string | null
): Promise<{ ok: boolean; delivered: boolean; configured: boolean }> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (sessionToken) {
      headers.Authorization = `Bearer ${sessionToken}`;
    }
    const res = await fetch('/api/whatsapp/notify', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      delivered?: boolean;
      configured?: boolean;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      delivered: Boolean(data.delivered),
      configured: Boolean(data.configured),
    };
  } catch {
    return { ok: false, delivered: false, configured: false };
  }
}
