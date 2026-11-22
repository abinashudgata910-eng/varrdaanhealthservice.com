import { useState } from 'react';
import { Check, Copy, ExternalLink, MessageCircle, X } from 'lucide-react';
import { StoreConfig } from '../types/store';
import { buildWhatsAppUrl } from '../utils/commerce';

interface WhatsAppFloatProps {
  store: StoreConfig;
}

export function WhatsAppFloat({ store }: WhatsAppFloatProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const defaultMessage = `Namaste ${store.name}, I would like to enquire about your products and delivery timeline.`;
  const waUrl = buildWhatsAppUrl(store.whatsappNumber, defaultMessage);

  const handleCopy = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(store.phoneDisplay).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="fixed right-4 bottom-4 z-40 flex flex-col items-end gap-2.5 sm:right-6 sm:bottom-6">
      {open && (
        <div
          role="dialog"
          aria-label="WhatsApp quick support"
          className="w-72 rounded-xl border border-zinc-200 bg-white p-4 shadow-lg"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-zinc-900">
                Order on WhatsApp
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">
                Replies in 15 mins · {store.phoneDisplay}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close WhatsApp popup"
              className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <p className="mt-3 rounded-lg bg-zinc-50 p-3 text-xs leading-relaxed text-zinc-700">
            “{defaultMessage}”
          </p>

          <div className="mt-3 flex gap-2">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#166534]"
            >
              <span>Open WhatsApp</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy WhatsApp phone number"
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="WhatsApp support"
        aria-expanded={open}
        className="inline-flex h-12 items-center gap-2 rounded-full bg-[#15803D] px-4 text-sm font-semibold text-white shadow-md transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#166534] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
      >
        <MessageCircle className="h-4 w-4" aria-hidden="true" />
        <span>WhatsApp</span>
      </button>
    </div>
  );
}
