import type {
  PaymentSettlementRecord,
  SettlementStatus,
  SettlementType,
  UserRole,
} from '../types/vardaan.ts';

export const VARDAAN_UPI = {
  merchantName: 'VARDAAN HEALTH CARE',
  bankName: 'Union Bank of India',
  upiId: 'vardaanhealthcare@uboi',
  qrImagePath: '/assets/aistudio/upi-qr_9d653d47.jpeg',
} as const;

export const MIN_SETTLEMENT_AMOUNT_INR = 1;
export const MAX_SETTLEMENT_AMOUNT_INR = 500000;

export interface SettlementInputValidation {
  amountInr?: string;
  utrNumber?: string;
  requestId?: string;
  notes?: string;
}

export interface SettlementStats {
  totalCount: number;
  pendingCount: number;
  pendingAmountInr: number;
  verifiedCount: number;
  verifiedAmountInr: number;
  rejectedCount: number;
  customerUpiVerifiedInr: number;
  partnerCodVerifiedInr: number;
  partnerCodPendingInr: number;
  healthPartnerSettledInr: number;
  deliveryPartnerSettledInr: number;
}

export interface PartnerSettlementSummary {
  submittedCount: number;
  pendingCount: number;
  pendingAmountInr: number;
  verifiedCount: number;
  verifiedAmountInr: number;
  rejectedCount: number;
}

export function sanitizeUtr(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase().slice(0, 40);
}

export function generateSettlementId(nowMs: number = Date.now()): string {
  const suffix = String(Math.floor(1000 + Math.random() * 9000));
  return `STL-${nowMs}-${suffix}`;
}

export function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: safe % 1 === 0 ? 0 : 2,
  }).format(safe);
}

export function buildUpiPaymentLink(options?: {
  amountInr?: number;
  note?: string;
}): string {
  const params = new URLSearchParams();
  params.set('pa', VARDAAN_UPI.upiId);
  params.set('pn', VARDAAN_UPI.merchantName);
  params.set('cu', 'INR');

  if (
    options?.amountInr !== undefined &&
    Number.isFinite(options.amountInr) &&
    options.amountInr >= MIN_SETTLEMENT_AMOUNT_INR &&
    options.amountInr <= MAX_SETTLEMENT_AMOUNT_INR
  ) {
    params.set('am', Number(options.amountInr).toFixed(2));
  }

  if (options?.note) {
    const cleanNote = options.note
      .replace(/[^\w\s\-./]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60);
    if (cleanNote) {
      params.set('tn', cleanNote);
    }
  }

  return `upi://pay?${params.toString()}`;
}

export function validateSettlementInput(input: {
  amountInr: number | string;
  utrNumber: string;
  requestId?: string;
  notes?: string;
}): SettlementInputValidation {
  const errors: SettlementInputValidation = {};

  const parsedAmount =
    typeof input.amountInr === 'number'
      ? input.amountInr
      : Number(String(input.amountInr).trim());

  if (
    !Number.isFinite(parsedAmount) ||
    parsedAmount < MIN_SETTLEMENT_AMOUNT_INR ||
    parsedAmount > MAX_SETTLEMENT_AMOUNT_INR
  ) {
    errors.amountInr = `Enter a valid amount between ₹${MIN_SETTLEMENT_AMOUNT_INR} and ₹${MAX_SETTLEMENT_AMOUNT_INR.toLocaleString('en-IN')}.`;
  }

  const cleanUtr = sanitizeUtr(input.utrNumber || '');
  if (cleanUtr.length < 6 || cleanUtr.length > 40) {
    errors.utrNumber =
      'Enter the 12-digit UPI UTR / Transaction Reference ID (6–40 alphanumeric characters).';
  }

  if (input.requestId && !/^[a-zA-Z0-9_-]{2,64}$/.test(input.requestId.trim())) {
    errors.requestId = 'Request ID may only contain letters, numbers, hyphens, or underscores.';
  }

  if (input.notes && input.notes.trim().length > 400) {
    errors.notes = 'Notes must be 400 characters or fewer.';
  }

  return errors;
}

export function getSettlementTypeLabel(type: SettlementType): string {
  return type === 'customer_online_upi'
    ? 'Customer Online UPI'
    : 'Partner COD Settlement';
}

export function getSettlementStatusLabel(status: SettlementStatus): string {
  if (status === 'verified') return 'Verified & Settled';
  if (status === 'rejected') return 'Rejected';
  return 'Pending Verification';
}

export function computeSettlementStats(
  settlements: PaymentSettlementRecord[]
): SettlementStats {
  const stats: SettlementStats = {
    totalCount: settlements.length,
    pendingCount: 0,
    pendingAmountInr: 0,
    verifiedCount: 0,
    verifiedAmountInr: 0,
    rejectedCount: 0,
    customerUpiVerifiedInr: 0,
    partnerCodVerifiedInr: 0,
    partnerCodPendingInr: 0,
    healthPartnerSettledInr: 0,
    deliveryPartnerSettledInr: 0,
  };

  for (const s of settlements) {
    const amt = Number.isFinite(s.amountInr) && s.amountInr > 0 ? s.amountInr : 0;
    if (s.status === 'pending_verification') {
      stats.pendingCount += 1;
      stats.pendingAmountInr += amt;
      if (s.settlementType === 'partner_cod_settlement') {
        stats.partnerCodPendingInr += amt;
      }
    } else if (s.status === 'verified') {
      stats.verifiedCount += 1;
      stats.verifiedAmountInr += amt;
      if (s.settlementType === 'customer_online_upi') {
        stats.customerUpiVerifiedInr += amt;
      } else {
        stats.partnerCodVerifiedInr += amt;
        if (s.submittedByRole === 'health_partner') {
          stats.healthPartnerSettledInr += amt;
        } else if (s.submittedByRole === 'delivery_partner') {
          stats.deliveryPartnerSettledInr += amt;
        }
      }
    } else if (s.status === 'rejected') {
      stats.rejectedCount += 1;
    }
  }

  return stats;
}

export function computePartnerSettlementSummary(
  uid: string,
  phone: string,
  settlements: PaymentSettlementRecord[]
): PartnerSettlementSummary {
  const mine = settlements.filter(
    (s) => s.submittedByUid === uid || (phone && s.submittedByPhone === phone)
  );
  let pendingCount = 0;
  let pendingAmountInr = 0;
  let verifiedCount = 0;
  let verifiedAmountInr = 0;
  let rejectedCount = 0;

  for (const s of mine) {
    const amt = Number.isFinite(s.amountInr) && s.amountInr > 0 ? s.amountInr : 0;
    if (s.status === 'pending_verification') {
      pendingCount += 1;
      pendingAmountInr += amt;
    } else if (s.status === 'verified') {
      verifiedCount += 1;
      verifiedAmountInr += amt;
    } else if (s.status === 'rejected') {
      rejectedCount += 1;
    }
  }

  return {
    submittedCount: mine.length,
    pendingCount,
    pendingAmountInr,
    verifiedCount,
    verifiedAmountInr,
    rejectedCount,
  };
}

export function filterSettlements(
  settlements: PaymentSettlementRecord[],
  filters: {
    type?: 'all' | SettlementType;
    status?: 'all' | SettlementStatus;
    role?: 'all' | UserRole;
    search?: string;
  }
): PaymentSettlementRecord[] {
  const q = (filters.search || '').trim().toLowerCase();
  return settlements.filter((s) => {
    if (filters.type && filters.type !== 'all' && s.settlementType !== filters.type) {
      return false;
    }
    if (filters.status && filters.status !== 'all' && s.status !== filters.status) {
      return false;
    }
    if (filters.role && filters.role !== 'all' && s.submittedByRole !== filters.role) {
      return false;
    }
    if (q) {
      const haystack = [
        s.settlementId,
        s.requestId,
        s.utrNumber,
        s.submittedByName,
        s.submittedByPhone,
        s.notes,
        s.adminNote || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}
