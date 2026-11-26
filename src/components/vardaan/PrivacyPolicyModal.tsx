import { ShieldCheck, Trash2, X } from 'lucide-react';
import { MOBILE_STORE_CONFIG } from '../../utils/mobileApp';

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
}

export function PrivacyPolicyModal({ open, onClose }: PrivacyPolicyModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck
              className="h-5 w-5 text-[#0F766E]"
              aria-hidden="true"
            />
            <div>
              <h2
                id="privacy-modal-title"
                className="text-base font-bold text-slate-950"
              >
                Privacy Policy &amp; Account Deletion
              </h2>
              <p className="text-xs text-slate-500">
                {MOBILE_STORE_CONFIG.appName} ({MOBILE_STORE_CONFIG.appId})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy policy"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4 text-xs leading-relaxed text-slate-700">
          <section>
            <h3 className="text-sm font-semibold text-slate-950">
              1. Healthcare &amp; Dispatch Data We Collect
            </h3>
            <p className="mt-1">
              To fulfill 1-hour home healthcare requests (medicine delivery, home
              treatment, Home ICU setup, and lab sample collection), Vardaan
              Health collects only the details needed for dispatch and safety:
              your name, mobile number, doorstep address, optional GPS map pin,
              uploaded prescription images, and UPI UTR payment reference
              numbers. Partners and doctors submit professional license or
              driving license documents for Admin verification.
            </p>
          </section>

          <section>
            <h3 className="text-sm font-semibold text-slate-950">
              2. Device Permissions (Android &amp; iOS)
            </h3>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>
                <strong>Location (When In Use):</strong> Used only when you tap
                &ldquo;Use My GPS&rdquo; or drop a doorstep pin so health and
                delivery partners reach your home accurately within 60 minutes.
              </li>
              <li>
                <strong>Camera / Photo Library:</strong> Used only when you
                choose to upload a doctor prescription, partner KYC credential,
                or UPI payment screenshot.
              </li>
            </ul>
          </section>

          <section>
            <h3 className="text-sm font-semibold text-slate-950">
              3. Data Security &amp; Third-Party Sharing
            </h3>
            <p className="mt-1">
              Passwords are salted and hashed with cryptographic{' '}
              <span className="font-mono">scrypt</span>. We never sell patient
              data. Booking details are shared exclusively with the
              Admin-verified Doctor, Health Partner, or Delivery Partner
              assigned to your active care request.
            </p>
          </section>

          <section className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-rose-900">
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <h3>4. Request Account &amp; Data Deletion</h3>
            </div>
            <p className="mt-1 text-rose-950/90">
              You may request permanent deletion of your Vardaan Health account,
              phone profile, saved prescriptions, and non-statutory booking logs
              at any time by contacting our Data Protection Desk:
            </p>
            <ul className="mt-2 space-y-1 font-mono text-[11px] text-rose-950">
              <li>Email: {MOBILE_STORE_CONFIG.privacyContactEmail}</li>
              <li>Phone / WhatsApp: {MOBILE_STORE_CONFIG.helplinePhone}</li>
            </ul>
            <p className="mt-1.5 text-[11px] text-rose-900/80">
              Verified deletion requests are completed within 7 business days
              (regulatory medical/tax settlement records are retained only where
              mandated by Indian law).
            </p>
          </section>
        </div>

        <div className="border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl bg-[#0F766E] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] cursor-pointer"
          >
            Close Policy
          </button>
        </div>
      </div>
    </div>
  );
}
