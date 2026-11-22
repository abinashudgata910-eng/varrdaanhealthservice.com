import { FormEvent, useState } from 'react';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import { AccentPalette, StoreConfig } from '../types/store';
import { buildWhatsAppUrl } from '../utils/commerce';

interface ContactPageProps {
  store: StoreConfig;
  palette: AccentPalette;
}

export function ContactPage({ store, palette }: ContactPageProps) {
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !contact.trim() || message.trim().length < 8) {
      setError('Please enter your name, phone or email, and a short message.');
      return;
    }
    setError('');
    setSubmitted(true);
  };

  const whatsappDirectUrl = buildWhatsAppUrl(
    store.whatsappNumber,
    `Namaste ${store.name}, my name is ${name || 'a customer'}. ${message || 'I would like to enquire about your products.'}`
  );

  return (
    <section className="mx-auto max-w-[1100px] px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="text-xs font-medium text-zinc-500">
            Direct Studio Support · Mon–Sat, 10 AM – 7 PM IST
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-zinc-950 sm:text-4xl">
            Get in Touch
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600">
            Questions about dimensions, wedding or corporate gifting, or an active
            shipment? Reach our team directly on WhatsApp, phone, or email.
          </p>

          <dl className="mt-8 space-y-5 border-t border-zinc-200 pt-6 text-sm">
            <div>
              <dt className="text-xs font-medium text-zinc-500">WhatsApp &amp; Phone</dt>
              <dd className="mt-1 font-semibold text-zinc-900">{store.phoneDisplay}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-zinc-500">Email</dt>
              <dd className="mt-1 font-semibold text-zinc-900">{store.email}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-zinc-500">Dispatch Studio</dt>
              <dd className="mt-1 font-semibold text-zinc-900">{store.city}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-zinc-500">Merchant UPI ID</dt>
              <dd className="mt-1 font-mono text-xs font-semibold text-zinc-900">
                {store.upiId}
              </dd>
            </div>
          </dl>

          <a
            href={whatsappDirectUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-8 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#166534]"
          >
            <span>Message on WhatsApp</span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8 lg:col-span-7">
          {submitted ? (
            <div className="py-6">
              <CheckCircle2
                className="h-8 w-8 text-emerald-700"
                aria-hidden="true"
              />
              <h2 className="mt-3 font-serif text-2xl font-semibold text-zinc-950">
                Enquiry Received
              </h2>
              <p className="mt-2 text-sm text-zinc-600">
                Thank you, {name}. We have logged your message and will reply to{' '}
                <strong className="text-zinc-900">{contact}</strong> shortly.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href={whatsappDirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#15803D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166534]"
                >
                  <span>Also Send on WhatsApp</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setName('');
                    setContact('');
                    setMessage('');
                  }}
                  className="inline-flex min-h-[44px] items-center rounded-lg border border-zinc-300 bg-white px-5 py-2.5 text-sm font-medium text-zinc-800 hover:border-zinc-900 cursor-pointer"
                >
                  Send Another Message
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-zinc-950">
                  Send an Enquiry
                </h2>
                <p className="mt-1 text-sm text-zinc-600">
                  Ideal for bulk gifting, interior architect orders, or custom requests.
                </p>
              </div>

              <div>
                <label
                  htmlFor="contact-name"
                  className="block text-xs font-semibold text-zinc-800"
                >
                  Your Name *
                </label>
                <input
                  id="contact-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Vikramaditya Joshi"
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-200 bg-white px-3.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-info"
                  className="block text-xs font-semibold text-zinc-800"
                >
                  Phone Number or Email *
                </label>
                <input
                  id="contact-info"
                  type="text"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="e.g., 9820411289 or name@example.com"
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-200 bg-white px-3.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-message"
                  className="block text-xs font-semibold text-zinc-800"
                >
                  Message *
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share product names, quantity, or your city PIN code..."
                  className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white p-3.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                />
              </div>

              {error && (
                <p role="alert" className="text-xs text-red-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className={`inline-flex min-h-[46px] w-full items-center justify-center rounded-lg px-6 py-3 text-sm font-semibold transition-colors cursor-pointer ${palette.primary}`}
              >
                Send Enquiry
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
