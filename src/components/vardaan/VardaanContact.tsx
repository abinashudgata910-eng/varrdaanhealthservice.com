import { FormEvent, useState } from 'react';
import { CheckCircle2, ExternalLink, MapPin } from 'lucide-react';
import { SelectedMapLocation } from '../../utils/mapsHelpers';
import { buildVardaanWhatsAppUrl, VARDAAN_BRAND } from '../../utils/vardaan';
import { VardaanLocationMapPicker } from './VardaanLocationMapPicker';

interface VardaanContactProps {
  onBookFromMapLocation?: (location: SelectedMapLocation) => void;
}

export function VardaanContact({ onBookFromMapLocation }: VardaanContactProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || message.trim().length < 6) {
      setError('Please enter your name, phone number, and a brief care query.');
      return;
    }
    setError('');
    setSent(true);
  };

  const waLink = buildVardaanWhatsAppUrl(
    `Namaste Vardaan Health! Name: ${name || 'Patient'}, Phone: ${phone || ''}. ${message || 'I need 1-hour home healthcare assistance.'}`
  );

  return (
    <section className="mx-auto max-w-[1080px] px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="text-xs font-semibold text-[#0F766E]">
            24&times;7 Care &amp; Emergency Home ICU Helpline
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">
            Contact {VARDAAN_BRAND.name}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            For urgent 1-hour medicine delivery, Home ICU setup, doctor home visits, or
            partner onboarding verification, reach our command desk directly.
          </p>

          <dl className="mt-7 space-y-4 border-t border-slate-200 pt-6 text-sm">
            <div>
              <dt className="text-xs font-medium text-slate-500">WhatsApp &amp; Helpline</dt>
              <dd className="mt-0.5 font-mono text-base font-bold text-slate-950">
                {VARDAAN_BRAND.phoneDisplay} ({VARDAAN_BRAND.phoneRaw})
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Official Email</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">{VARDAAN_BRAND.email}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Website</dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold text-[#0F766E]">
                {VARDAAN_BRAND.website}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Service SLA</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                Medicine Delivery, Home Treatment, Home ICU &amp; Lab Collection within 60 mins
              </dd>
            </div>
          </dl>

          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-7 inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166534]"
          >
            <span>WhatsApp {VARDAAN_BRAND.phoneRaw}</span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7">
          {sent ? (
            <div className="py-6">
              <CheckCircle2 className="h-8 w-8 text-emerald-700" aria-hidden="true" />
              <h2 className="mt-3 text-2xl font-bold text-slate-950">
                Support Message Logged
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Thank you, {name}. Our care coordinator will call back on{' '}
                <strong className="font-mono text-slate-900">{phone}</strong> shortly.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href={waLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white"
                >
                  <span>Also Send on WhatsApp</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setSent(false);
                    setName('');
                    setPhone('');
                    setMessage('');
                  }}
                  className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 cursor-pointer"
                >
                  Send Another Query
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <h2 className="text-xl font-bold text-slate-950">
                Request a Care Callback
              </h2>
              <div>
                <label htmlFor="vc-name" className="block text-xs font-semibold text-slate-800">
                  Your Name *
                </label>
                <input
                  id="vc-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 px-3.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="vc-phone" className="block text-xs font-semibold text-slate-800">
                  Mobile Number *
                </label>
                <input
                  id="vc-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9861312048"
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-200 px-3.5 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="vc-msg" className="block text-xs font-semibold text-slate-800">
                  How can Vardaan Health help? *
                </label>
                <textarea
                  id="vc-msg"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe medicine requirement, home nursing, Home ICU setup, or partner verification query..."
                  className="mt-1.5 w-full rounded-lg border border-slate-200 p-3.5 text-sm"
                />
              </div>
              {error && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {error}
                </p>
              )}
              <button
                type="submit"
                className="inline-flex min-h-[46px] w-full items-center justify-center rounded-lg bg-[#0F766E] px-6 py-3 text-sm font-semibold text-white hover:bg-[#115E59] cursor-pointer"
              >
                Submit Enquiry
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Interactive Google Maps Coverage & Doorstep Pin Finder */}
      <div className="mt-12 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F766E]">
            <MapPin className="h-4 w-4" aria-hidden="true" />
            <span>Interactive Google Maps Location Finder</span>
          </div>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">
            Find &amp; Share Your Doorstep Pin
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Search your neighborhood, use your GPS location, or tap anywhere on the map to
            pinpoint your home address for 1-hour medicine delivery or nursing care.
          </p>
        </div>

        <div className="mt-6">
          <VardaanLocationMapPicker
            actionLabel={
              onBookFromMapLocation ? 'Book 1-Hour Care at This Pin' : undefined
            }
            onActionClick={onBookFromMapLocation}
          />
        </div>
      </div>
    </section>
  );
}
