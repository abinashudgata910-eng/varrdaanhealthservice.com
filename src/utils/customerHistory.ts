import type {
  PaymentSettlementRecord,
  RequestDocumentCategory,
  RequestDocumentRecord,
  ServiceRequestRecord,
  ServiceType,
  UserRole,
} from '../types/vardaan.ts';
import { formatInr } from './settlements.ts';
import { getServiceLabel, ROLE_LABELS } from './vardaan.ts';

export type CustomerHistoryFilter =
  | 'all'
  | 'report'
  | 'prescription'
  | 'medicine_bill';

export interface CustomerHistoryItem {
  id: string;
  category: RequestDocumentCategory;
  source: 'request_document' | 'booking_prescription' | 'upi_payment_receipt';
  requestId: string;
  serviceType?: ServiceType;
  title: string;
  subtitle: string;
  notes?: string;
  amountInr?: number;
  referenceCode?: string;
  paymentStatus?: PaymentSettlementRecord['status'];
  fileName?: string;
  fileDataUrl?: string;
  issuedByName: string;
  issuedByRole: UserRole;
  createdAtMs: number;
}

export interface CustomerHistorySummary {
  totalDocuments: number;
  reportsCount: number;
  prescriptionsCount: number;
  medicineBillsCount: number;
  totalBilledInr: number;
}

export const DOCUMENT_CATEGORY_LABELS: Record<RequestDocumentCategory, string> = {
  report: 'Lab / Clinical Report',
  prescription: 'Prescription',
  medicine_bill: 'Medicine Bill',
};

const VALID_DOC_CATEGORIES = new Set<RequestDocumentCategory>([
  'report',
  'prescription',
  'medicine_bill',
]);

export function isValidDocumentCategory(
  value: unknown
): value is RequestDocumentCategory {
  return VALID_DOC_CATEGORIES.has(
    String(value || '').trim() as RequestDocumentCategory
  );
}

export function normalizeLast10Digits(raw: unknown): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

/**
 * Aggregates every Report, Prescription (booking-time + doctor/partner/admin uploaded),
 * and Medicine Bill / UPI Payment Receipt belonging to a customer, sorted newest-first.
 */
export function buildCustomerHistoryItems(
  requests: ServiceRequestRecord[],
  settlements: PaymentSettlementRecord[]
): CustomerHistoryItem[] {
  const items: CustomerHistoryItem[] = [];
  const requestById = new Map<string, ServiceRequestRecord>();

  for (const req of requests) {
    requestById.set(req.requestId, req);

    // 1. All attached reports, prescriptions, and medicine bills on this request
    if (Array.isArray(req.documents)) {
      for (const doc of req.documents) {
        if (!isValidDocumentCategory(doc.category)) continue;
        items.push({
          id: doc.documentId,
          category: doc.category,
          source: 'request_document',
          requestId: req.requestId,
          serviceType: req.serviceType,
          title: doc.title,
          subtitle: `${getServiceLabel(req.serviceType)} · ${req.requestId}`,
          notes: doc.notes,
          amountInr:
            typeof doc.amountInr === 'number' && Number.isFinite(doc.amountInr)
              ? doc.amountInr
              : undefined,
          referenceCode: doc.billNumber,
          fileName: doc.fileName,
          fileDataUrl: doc.fileDataUrl,
          issuedByName: doc.uploadedByName,
          issuedByRole: doc.uploadedByRole,
          createdAtMs: doc.createdAtMs,
        });
      }
    }

    // 2. Booking-time prescription photo uploaded by the customer
    if (req.prescriptionPhotoDataUrl) {
      items.push({
        id: `booking-rx-${req.requestId}`,
        category: 'prescription',
        source: 'booking_prescription',
        requestId: req.requestId,
        serviceType: req.serviceType,
        title: `Uploaded Prescription (${getServiceLabel(req.serviceType)})`,
        subtitle: `Submitted during 1-hour booking · ${req.requestId}`,
        notes: req.notes || undefined,
        fileName: `prescription-${req.requestId}.jpg`,
        fileDataUrl: req.prescriptionPhotoDataUrl,
        issuedByName: req.customerName,
        issuedByRole: 'customer',
        createdAtMs: req.createdAtMs,
      });
    }
  }

  // 3. Customer online UPI payment receipts (shown under Medicine Bills & Receipts)
  for (const settlement of settlements) {
    if (settlement.settlementType !== 'customer_online_upi') continue;
    const matchedRequest = requestById.get(settlement.requestId);
    items.push({
      id: `upi-bill-${settlement.settlementId}`,
      category: 'medicine_bill',
      source: 'upi_payment_receipt',
      requestId: settlement.requestId,
      serviceType: matchedRequest?.serviceType,
      title: matchedRequest
        ? `UPI Payment Receipt — ${getServiceLabel(matchedRequest.serviceType)}`
        : `Online UPI Payment Receipt (${settlement.requestId})`,
      subtitle: `UTR: ${settlement.utrNumber} · Paid to ${settlement.upiIdPaidTo}`,
      notes: settlement.notes || settlement.adminNote || undefined,
      amountInr: settlement.amountInr,
      referenceCode: settlement.utrNumber,
      paymentStatus: settlement.status,
      fileName: settlement.receiptPhotoName,
      fileDataUrl: settlement.receiptPhotoDataUrl,
      issuedByName: settlement.verifiedByName || settlement.submittedByName,
      issuedByRole: settlement.verifiedByName ? 'admin' : settlement.submittedByRole,
      createdAtMs: settlement.createdAtMs,
    });
  }

  return items.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export function summarizeCustomerHistory(
  items: CustomerHistoryItem[]
): CustomerHistorySummary {
  let reportsCount = 0;
  let prescriptionsCount = 0;
  let medicineBillsCount = 0;
  let totalBilledInr = 0;

  for (const item of items) {
    if (item.category === 'report') {
      reportsCount += 1;
    } else if (item.category === 'prescription') {
      prescriptionsCount += 1;
    } else if (item.category === 'medicine_bill') {
      medicineBillsCount += 1;
      if (typeof item.amountInr === 'number' && Number.isFinite(item.amountInr)) {
        totalBilledInr += item.amountInr;
      }
    }
  }

  return {
    totalDocuments: items.length,
    reportsCount,
    prescriptionsCount,
    medicineBillsCount,
    totalBilledInr: Math.round(totalBilledInr * 100) / 100,
  };
}

export function filterCustomerHistoryItems(
  items: CustomerHistoryItem[],
  category: CustomerHistoryFilter,
  query: string = ''
): CustomerHistoryItem[] {
  const cleanQuery = query.trim().toLowerCase();
  return items.filter((item) => {
    if (category !== 'all' && item.category !== category) {
      return false;
    }
    if (!cleanQuery) return true;
    const haystack = [
      item.title,
      item.subtitle,
      item.requestId,
      item.notes || '',
      item.referenceCode || '',
      item.issuedByName,
      DOCUMENT_CATEGORY_LABELS[item.category],
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(cleanQuery);
  });
}

export interface NewRequestDocumentInput {
  category: RequestDocumentCategory;
  title: string;
  notes?: string;
  amountInr?: number | string;
  billNumber?: string;
  fileName?: string;
  fileDataUrl?: string;
}

export function validateNewDocumentInput(
  input: Partial<NewRequestDocumentInput>
): { ok: true; normalized: Omit<RequestDocumentRecord, 'documentId' | 'requestId' | 'uploadedByUid' | 'uploadedByName' | 'uploadedByRole' | 'createdAtMs'> } | { ok: false; error: string } {
  if (!isValidDocumentCategory(input.category)) {
    return {
      ok: false,
      error: 'Please choose Report, Prescription, or Medicine Bill.',
    };
  }

  const title = String(input.title || '').trim().slice(0, 140);
  if (title.length < 3) {
    return {
      ok: false,
      error: 'Please enter a descriptive title (at least 3 characters).',
    };
  }

  const notes = String(input.notes || '').trim().slice(0, 1200) || undefined;
  const billNumber =
    String(input.billNumber || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9/_-]/g, '')
      .slice(0, 40) || undefined;

  let amountInr: number | undefined;
  if (
    input.amountInr !== undefined &&
    input.amountInr !== null &&
    String(input.amountInr).trim() !== ''
  ) {
    const parsed = Number(input.amountInr);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 500_000) {
      return {
        ok: false,
        error: 'Bill amount must be a valid number between ₹0 and ₹5,00,000.',
      };
    }
    amountInr = Math.round(parsed * 100) / 100;
  }

  if (input.category === 'medicine_bill' && (amountInr === undefined || amountInr <= 0)) {
    return {
      ok: false,
      error: 'Please enter the medicine bill total amount in ₹.',
    };
  }

  const fileName =
    String(input.fileName || '').trim().slice(0, 160) || undefined;

  return {
    ok: true,
    normalized: {
      category: input.category,
      title,
      notes,
      amountInr,
      billNumber,
      fileName,
      fileDataUrl:
        typeof input.fileDataUrl === 'string' && input.fileDataUrl.trim()
          ? input.fileDataUrl.trim()
          : undefined,
    },
  };
}

/**
 * Generates a plain-text record summary suitable for safe Blob download (zero HTML injection).
 */
export function buildDownloadableRecordText(
  item: CustomerHistoryItem,
  customerName: string,
  customerPhone: string
): string {
  const lines = [
    '====================================================',
    'VARDAAN HEALTH — PATIENT MEDICAL & BILLING RECORD',
    'Website: vardaanhealthservice.com | Helpline: +91 98613 12048',
    '====================================================',
    `Record Type : ${DOCUMENT_CATEGORY_LABELS[item.category]}`,
    `Title       : ${item.title}`,
    `Request ID  : ${item.requestId}`,
    `Patient     : ${customerName} (+91 ${customerPhone})`,
    `Issued By   : ${item.issuedByName} (${ROLE_LABELS[item.issuedByRole]})`,
    `Date & Time : ${new Date(item.createdAtMs).toLocaleString()}`,
  ];

  if (item.referenceCode) {
    lines.push(`Bill / Ref  : ${item.referenceCode}`);
  }
  if (typeof item.amountInr === 'number') {
    lines.push(`Amount      : ${formatInr(item.amountInr)}`);
  }
  if (item.paymentStatus) {
    lines.push(`Status      : ${item.paymentStatus.replace('_', ' ').toUpperCase()}`);
  }
  if (item.notes) {
    lines.push('', 'Details / Clinical Notes / Items:', item.notes);
  }
  lines.push('====================================================');
  return lines.join('\n');
}
