import { useMemo, useState } from 'react';
import {
  Calendar,
  Download,
  Eye,
  FileText,
  Receipt,
  Search,
  Stethoscope,
  X,
} from 'lucide-react';
import {
  PaymentSettlementRecord,
  ServiceRequestRecord,
  VardaanUser,
} from '../../types/vardaan';
import {
  buildCustomerHistoryItems,
  buildDownloadableRecordText,
  CustomerHistoryFilter,
  CustomerHistoryItem,
  DOCUMENT_CATEGORY_LABELS,
  filterCustomerHistoryItems,
  summarizeCustomerHistory,
} from '../../utils/customerHistory';
import { formatInr } from '../../utils/settlements';
import { getServiceLabel, ROLE_LABELS } from '../../utils/vardaan';

interface CustomerHistoryPanelProps {
  customer: VardaanUser;
  requests: ServiceRequestRecord[];
  settlements: PaymentSettlementRecord[];
  onBookNew: () => void;
}

export function CustomerHistoryPanel({
  customer,
  requests,
  settlements,
  onBookNew,
}: CustomerHistoryPanelProps) {
  const [categoryFilter, setCategoryFilter] =
    useState<CustomerHistoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewItem, setPreviewItem] = useState<CustomerHistoryItem | null>(
    null
  );

  const allItems = useMemo(
    () => buildCustomerHistoryItems(requests, settlements),
    [requests, settlements]
  );
  const summary = useMemo(
    () => summarizeCustomerHistory(allItems),
    [allItems]
  );
  const filteredItems = useMemo(
    () => filterCustomerHistoryItems(allItems, categoryFilter, searchQuery),
    [allItems, categoryFilter, searchQuery]
  );

  const sortedRequests = useMemo(
    () => [...requests].sort((a, b) => b.createdAtMs - a.createdAtMs),
    [requests]
  );

  const handleDownloadRecord = (item: CustomerHistoryItem) => {
    const content = buildDownloadableRecordText(
      item,
      customer.fullName,
      customer.phone
    );
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeBase = `${item.category}-${item.requestId}`.replace(
      /[^a-zA-Z0-9_-]/g,
      '-'
    );
    a.download = `${safeBase}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip — Clickable category cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          className={`rounded-xl border bg-white p-4 text-left transition-colors cursor-pointer ${
            categoryFilter === 'all'
              ? 'border-[#0F766E] ring-1 ring-[#0F766E]'
              : 'border-slate-200 hover:border-[#0F766E]'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">All Records</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-950 tabular-nums">
            {summary.totalDocuments}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Reports, Rx &amp; Bills
          </p>
        </button>

        <button
          type="button"
          onClick={() => setCategoryFilter('report')}
          className={`rounded-xl border bg-white p-4 text-left transition-colors cursor-pointer ${
            categoryFilter === 'report'
              ? 'border-[#0F766E] ring-1 ring-[#0F766E]'
              : 'border-slate-200 hover:border-[#0F766E]'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Lab &amp; Reports</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#0F766E] tabular-nums">
            {summary.reportsCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Diagnostic &amp; ICU charts
          </p>
        </button>

        <button
          type="button"
          onClick={() => setCategoryFilter('prescription')}
          className={`rounded-xl border bg-white p-4 text-left transition-colors cursor-pointer ${
            categoryFilter === 'prescription'
              ? 'border-[#0F766E] ring-1 ring-[#0F766E]'
              : 'border-slate-200 hover:border-[#0F766E]'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Prescriptions</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-950 tabular-nums">
            {summary.prescriptionsCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Doctor &amp; uploaded Rx
          </p>
        </button>

        <button
          type="button"
          onClick={() => setCategoryFilter('medicine_bill')}
          className={`rounded-xl border bg-white p-4 text-left transition-colors cursor-pointer ${
            categoryFilter === 'medicine_bill'
              ? 'border-[#0F766E] ring-1 ring-[#0F766E]'
              : 'border-slate-200 hover:border-[#0F766E]'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Medicine Bills</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {summary.medicineBillsCount}
          </p>
          <p className="mt-0.5 font-mono text-[11px] font-semibold text-emerald-700 tabular-nums">
            Total: {formatInr(summary.totalBilledInr)}
          </p>
        </button>
      </div>

      {/* Filter Bar & Search */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Filter medical history records"
        >
          {(
            [
              ['all', `All (${summary.totalDocuments})`],
              ['report', `Reports (${summary.reportsCount})`],
              ['prescription', `Prescriptions (${summary.prescriptionsCount})`],
              ['medicine_bill', `Medicine Bills (${summary.medicineBillsCount})`],
            ] as [CustomerHistoryFilter, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setCategoryFilter(key)}
              className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                categoryFilter === key
                  ? 'border-[#0F766E] bg-[#0F766E] text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search reports, prescriptions, or medicine bills"
            placeholder="Search by title, Request ID, or bill..."
            className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 focus:border-[#0F766E] focus:outline-none"
          />
        </div>
      </div>

      {/* Document Cards List */}
      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <FileText
            className="mx-auto h-8 w-8 text-slate-300"
            aria-hidden="true"
          />
          <p className="mt-3 text-base font-bold text-slate-900">
            {allItems.length === 0
              ? 'No reports, prescriptions, or medicine bills yet'
              : 'No matching records found'}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            {allItems.length === 0
              ? 'Every prescription you upload while booking and every diagnostic report, doctor prescription, or medicine bill issued for your bookings will appear permanently here.'
              : 'Try clearing your search or selecting "All" to view every saved medical record.'}
          </p>
          {allItems.length === 0 && (
            <button
              type="button"
              onClick={onBookNew}
              className="mt-5 inline-flex min-h-[44px] items-center rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              Book 1-Hour Care
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const CategoryIcon =
              item.category === 'report'
                ? FileText
                : item.category === 'prescription'
                  ? Stethoscope
                  : Receipt;

            return (
              <article
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white p-5"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                        item.category === 'report'
                          ? 'bg-teal-50 text-[#0F766E]'
                          : item.category === 'prescription'
                            ? 'bg-sky-50 text-sky-700'
                            : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      <CategoryIcon className="h-5 w-5" aria-hidden="true" />
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-[#0F766E]">
                          {DOCUMENT_CATEGORY_LABELS[item.category]}
                        </span>
                        <span aria-hidden="true">&middot;</span>
                        <span className="font-mono font-semibold text-slate-800">
                          {item.requestId}
                        </span>
                        {item.referenceCode && (
                          <>
                            <span aria-hidden="true">&middot;</span>
                            <span className="font-mono text-slate-600">
                              Ref: {item.referenceCode}
                            </span>
                          </>
                        )}
                        {item.paymentStatus && (
                          <>
                            <span aria-hidden="true">&middot;</span>
                            <span
                              className={`font-semibold uppercase ${
                                item.paymentStatus === 'verified'
                                  ? 'text-emerald-700'
                                  : item.paymentStatus === 'rejected'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              {item.paymentStatus.replace('_', ' ')}
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="text-base font-bold text-slate-950">
                        {item.title}
                      </h3>

                      <p className="text-xs text-slate-600">{item.subtitle}</p>

                      {item.notes && (
                        <p className="text-xs leading-relaxed text-slate-700">
                          {item.notes}
                        </p>
                      )}

                      <p className="text-[11px] text-slate-500">
                        Issued by{' '}
                        <span className="font-semibold text-slate-700">
                          {item.issuedByName}
                        </span>{' '}
                        ({ROLE_LABELS[item.issuedByRole]}) &middot;{' '}
                        {new Date(item.createdAtMs).toLocaleString([], {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-start gap-2 sm:items-end">
                    {typeof item.amountInr === 'number' && (
                      <p className="font-mono text-lg font-bold text-emerald-700 tabular-nums">
                        {formatInr(item.amountInr)}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        aria-label={`View ${item.title}`}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-800 hover:border-[#0F766E] hover:text-[#0F766E] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View Document</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadRecord(item)}
                        aria-label={`Download summary for ${item.title}`}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:border-slate-900 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Download</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Past & Ongoing Booking Archive */}
      {sortedRequests.length > 0 && (
        <div className="space-y-3 border-t border-slate-200 pt-6">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
            <h3 className="text-base font-bold text-slate-950">
              Complete Visit &amp; Order History ({sortedRequests.length})
            </h3>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {sortedRequests.map((req) => {
              const docCount =
                (Array.isArray(req.documents) ? req.documents.length : 0) +
                (req.prescriptionPhotoDataUrl ? 1 : 0);
              return (
                <div
                  key={`hist-req-${req.requestId}`}
                  className="rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-slate-900">
                      {req.requestId}
                    </span>
                    <span className="font-semibold uppercase text-slate-700">
                      {req.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-slate-950">
                    {getServiceLabel(req.serviceType)}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {req.address} &ndash; {req.pincode}
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    {new Date(req.createdAtMs).toLocaleString([], {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    &middot; {docCount} attached record{docCount === 1 ? '' : 's'}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Full-Screen Document Preview Modal */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Document preview: ${previewItem.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold text-[#0F766E]">
                  {DOCUMENT_CATEGORY_LABELS[previewItem.category]} &middot;{' '}
                  {previewItem.requestId}
                </p>
                <h3 className="mt-0.5 text-lg font-bold text-slate-950">
                  {previewItem.title}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Issued by {previewItem.issuedByName} (
                  {ROLE_LABELS[previewItem.issuedByRole]}) &middot;{' '}
                  {new Date(previewItem.createdAtMs).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="Close medical document preview"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {(typeof previewItem.amountInr === 'number' ||
                previewItem.referenceCode) && (
                <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                  {typeof previewItem.amountInr === 'number' && (
                    <div>
                      <p className="text-[11px] font-semibold uppercase text-slate-500">
                        Bill / Paid Amount
                      </p>
                      <p className="mt-0.5 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                        {formatInr(previewItem.amountInr)}
                      </p>
                    </div>
                  )}
                  {previewItem.referenceCode && (
                    <div>
                      <p className="text-[11px] font-semibold uppercase text-slate-500">
                        Bill / Reference / UTR No.
                      </p>
                      <p className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                        {previewItem.referenceCode}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {previewItem.notes && (
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="text-xs font-semibold text-slate-800">
                    Details / Clinical Notes / Itemized Bill
                  </p>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {previewItem.notes}
                  </p>
                </div>
              )}

              {previewItem.fileDataUrl && (
                <div>
                  <p className="text-xs font-semibold text-slate-700">
                    Attached Scan / Photo{' '}
                    {previewItem.fileName ? `(${previewItem.fileName})` : ''}
                  </p>
                  <img
                    src={previewItem.fileDataUrl}
                    alt={previewItem.title}
                    className="mt-2 max-h-[360px] w-full rounded-xl border border-slate-200 bg-slate-50 object-contain"
                  />
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => handleDownloadRecord(previewItem)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#115E59] cursor-pointer"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download Copy</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="min-h-[44px] rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
