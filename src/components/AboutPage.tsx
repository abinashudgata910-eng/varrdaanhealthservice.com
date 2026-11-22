import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { STORE_FAQS } from '../data/defaultStore';
import { StoreConfig } from '../types/store';
import { formatINR } from '../utils/commerce';

interface AboutPageProps {
  store: StoreConfig;
}

const CRAFT_CLUSTERS = [
  {
    region: 'Bagru, Rajasthan',
    craft: 'Natural Indigo & Dabu Block Printing',
    note: 'Hand-carved teak blocks stamped onto organic cotton and vat-dyed in fermented indigo.',
  },
  {
    region: 'Kumbakonam & Moradabad',
    craft: 'Heavy-Gauge Solid Brassware',
    note: 'Sand-cast oil lamps and hand-beaten filter coffee vessels built to last decades.',
  },
  {
    region: 'Pondicherry & Bhujodi',
    craft: 'Studio Stoneware & Pit-Loom Khadi',
    note: 'Small-kiln glazed vessels paired with hand-spun Kutch cotton home textiles.',
  },
];

export function AboutPage({ store }: AboutPageProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <section className="mx-auto max-w-[1000px] px-4 py-12 sm:px-6 lg:px-8">
      <div className="border-b border-zinc-200 pb-8">
        <p className="text-xs font-medium text-zinc-500">
          Our Studio · {store.city}
        </p>
        <h1 className="mt-1 font-serif text-3xl font-semibold text-zinc-950 sm:text-4xl">
          About {store.name}
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-zinc-600">
          {store.tagline} We partner directly with multi-generational family workshops
          across India to bring calm, durable objects into everyday Indian homes.
        </p>
      </div>

      {/* Craft Clusters */}
      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {CRAFT_CLUSTERS.map((cluster) => (
          <article
            key={cluster.region}
            className="rounded-xl border border-zinc-200 bg-white p-6"
          >
            <p className="text-xs font-medium text-zinc-500">{cluster.region}</p>
            <h2 className="mt-2 font-serif text-lg font-semibold text-zinc-900">
              {cluster.craft}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600">
              {cluster.note}
            </p>
          </article>
        ))}
      </div>

      {/* Shipping & Payments Policy */}
      <div className="mt-12 rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
        <h2 className="font-serif text-2xl font-semibold text-zinc-950">
          Shipping, Payments &amp; Returns
        </h2>
        <div className="mt-5 grid gap-6 text-sm leading-relaxed text-zinc-600 md:grid-cols-2">
          <div>
            <h3 className="font-semibold text-zinc-900">Pan-India Delivery</h3>
            <p className="mt-1.5">
              Orders above{' '}
              <strong className="text-zinc-900">
                {formatINR(store.freeShippingThreshold)}
              </strong>{' '}
              ship free across India. Below that, a flat fee of{' '}
              <strong className="text-zinc-900">{formatINR(store.shippingFee)}</strong>{' '}
              applies. Dispatch takes 24–48 business hours.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-zinc-900">Transparent Payments</h3>
            <p className="mt-1.5">
              Pay instantaneously via UPI ({store.upiId}), opt for Cash on Delivery, or
              place your order over WhatsApp ({store.phoneDisplay}) with direct human
              assistance.
            </p>
          </div>
        </div>
      </div>

      {/* FAQ Accordion */}
      <div className="mt-12">
        <h2 className="font-serif text-2xl font-semibold text-zinc-950">
          Frequently Asked Questions
        </h2>
        <div className="mt-5 divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white">
          {STORE_FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={faq.question}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex min-h-[56px] w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-zinc-900 hover:bg-zinc-50 cursor-pointer"
                >
                  <span>{faq.question}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 text-sm leading-relaxed text-zinc-600">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
