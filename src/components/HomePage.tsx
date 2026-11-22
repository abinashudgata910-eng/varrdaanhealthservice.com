import { useState } from 'react';
import { ArrowRight, Package } from 'lucide-react';
import { HERO_IMAGE, STORE_TESTIMONIALS } from '../data/defaultStore';
import { AccentPalette, PageId, Product, StoreConfig } from '../types/store';
import { formatINR } from '../utils/commerce';
import { ProductCard } from './ProductCard';

interface HomePageProps {
  store: StoreConfig;
  products: Product[];
  palette: AccentPalette;
  onNavigate: (page: PageId) => void;
  onSelectProduct: (productId: string) => void;
  onQuickAdd: (product: Product) => void;
}

export function HomePage({
  store,
  products,
  palette,
  onNavigate,
  onSelectProduct,
  onQuickAdd,
}: HomePageProps) {
  const [heroError, setHeroError] = useState(false);
  const featuredProducts = products.filter((p) => p.featured).slice(0, 6);
  const displayProducts =
    featuredProducts.length > 0 ? featuredProducts : products.slice(0, 6);

  return (
    <div>
      {/* Section 1: Editorial Split Hero */}
      <section className="border-b border-zinc-200 bg-white">
        <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
          <div className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col justify-center lg:col-span-5">
              <p className="text-xs font-medium text-zinc-500">
                {store.city} · Pan-India Delivery
              </p>
              <h1 className="mt-3 font-serif text-4xl font-semibold leading-[1.12] tracking-tight text-zinc-950 sm:text-5xl">
                {store.heroTitle}
              </h1>
              <p className="mt-5 max-w-prose text-base leading-relaxed text-zinc-600">
                {store.heroSubtitle}
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  onClick={() => onNavigate('shop')}
                  className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold transition-colors duration-150 sm:w-auto cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 ${palette.primary}`}
                >
                  <span>Explore Collection</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('launch-kit')}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-zinc-300 bg-white px-5 py-3 text-sm font-medium text-zinc-800 transition-colors hover:border-zinc-900 hover:text-zinc-950 sm:w-auto cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
                >
                  Customize &amp; Export Site
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="h-full min-h-[260px] overflow-hidden rounded-2xl bg-zinc-100">
                {!heroError ? (
                  <img
                    src={HERO_IMAGE}
                    alt={`${store.name} sunlit living room featuring hand-beaten brassware, stoneware, and indigo block-printed cotton`}
                    referrerPolicy="no-referrer"
                    onError={() => setHeroError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-3 bg-zinc-100 p-8 text-center">
                    <Package className="h-10 w-10 text-zinc-400" aria-hidden="true" />
                    <p className="font-serif text-lg text-zinc-700">{store.name}</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Full-width Storefront Trust Strip below Hero Split */}
          <div className="mt-10 grid grid-cols-2 gap-6 border-t border-zinc-200 pt-7 md:grid-cols-4">
            <div>
              <p className="text-xs text-zinc-500">Free Delivery</p>
              <p className="mt-1 text-sm font-semibold text-zinc-900 tabular-nums">
                Orders above {formatINR(store.freeShippingThreshold)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Flexible Payments</p>
              <p className="mt-1 text-sm font-semibold text-zinc-900">
                UPI QR · COD · WhatsApp
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Dispatch Window</p>
              <p className="mt-1 text-sm font-semibold text-zinc-900">
                24–48 hrs across India
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Craft Provenance</p>
              <p className="mt-1 text-sm font-semibold text-zinc-900">
                4 family artisan clusters
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Featured Collection */}
      <section className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium text-zinc-500">
              Current Batch · {displayProducts.length} Editions
            </p>
            <h2 className="mt-1 font-serif text-3xl font-semibold text-zinc-950">
              Featured Collection
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('shop')}
            className={`inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold transition-colors cursor-pointer ${palette.softText} hover:underline`}
          >
            <span>View all {products.length} products</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-8 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
          {displayProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              palette={palette}
              onSelect={onSelectProduct}
              onQuickAdd={onQuickAdd}
            />
          ))}
        </div>
      </section>

      {/* Section 3: Why Choose Us + Adjacent Verified Customer Proof */}
      <section className="border-t border-zinc-200 bg-white">
        <div className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium text-zinc-500">
                Workshop to Home
              </p>
              <h2 className="mt-1 font-serif text-3xl font-semibold text-zinc-950">
                Honest materials, direct pricing, and personal WhatsApp care.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-zinc-600">
                Every object is commissioned directly from master workshops in Bagru,
                Kumbakonam, Moradabad, Bhujodi, and Mysuru. By shipping straight from our
                studio without retail markups, artisans earn fair wages and you pay transparent
                Indian Rupee prices.
              </p>

              <div className="mt-8 space-y-5 border-t border-zinc-200 pt-6">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900">
                    01. Small-Batch Craftsmanship
                  </h3>
                  <p className="mt-1 text-sm text-zinc-600">
                    Heavy-gauge food-safe brass, natural indigo mud-resist prints, and
                    high-fired stoneware made to age gracefully.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900">
                    02. Instant UPI &amp; WhatsApp Ordering
                  </h3>
                  <p className="mt-1 text-sm text-zinc-600">
                    Pay in seconds via UPI ({store.upiId}), Cash on Delivery, or confirm
                    your cart directly over WhatsApp with a real person.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900">
                    03. Breakage-Free Replacement Guarantee
                  </h3>
                  <p className="mt-1 text-sm text-zinc-600">
                    Double-walled honeycomb paper packing with 48-hour photo replacement
                    on any transit damage.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-6 lg:col-span-7">
              {STORE_TESTIMONIALS.map((item) => (
                <blockquote
                  key={item.id}
                  className="rounded-xl border border-zinc-200 bg-[#FAFAFA] p-6"
                >
                  <p className="text-sm leading-relaxed text-zinc-800">
                    “{item.quote}”
                  </p>
                  <footer className="mt-4 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                    <span className="font-semibold text-zinc-900">{item.author}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.role}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.city}</span>
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
