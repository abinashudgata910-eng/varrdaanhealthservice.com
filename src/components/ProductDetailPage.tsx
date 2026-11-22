import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Minus,
  Package,
  Plus,
  ShoppingBag,
} from 'lucide-react';
import { AccentPalette, PageId, Product, StoreConfig } from '../types/store';
import { buildWhatsAppUrl, formatINR } from '../utils/commerce';

interface ProductDetailPageProps {
  product: Product;
  store: StoreConfig;
  palette: AccentPalette;
  onBack: () => void;
  onAddToCart: (productId: string, variant: string, quantity: number) => void;
  onNavigate: (page: PageId) => void;
}

export function ProductDetailPage({
  product,
  store,
  palette,
  onBack,
  onAddToCart,
  onNavigate,
}: ProductDetailPageProps) {
  const [selectedVariant, setSelectedVariant] = useState(
    product.variants[0] || 'Standard'
  );
  const [quantity, setQuantity] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [imgError, setImgError] = useState(false);

  const handleAdd = () => {
    onAddToCart(product.id, selectedVariant, quantity);
    setAddedFeedback(true);
    window.setTimeout(() => setAddedFeedback(false), 1800);
  };

  const quickWhatsAppMsg = `Namaste ${store.name}, I would like to order:\n${product.name} (${selectedVariant}) × ${quantity} — ${formatINR(product.price * quantity)}\nPlease share delivery timeline.`;
  const quickWhatsAppUrl = buildWhatsAppUrl(store.whatsappNumber, quickWhatsAppMsg);

  return (
    <section className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-950 cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Shop</span>
      </button>

      {/* Contiguous Purchase Module */}
      <div className="mt-6 grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
        {/* Left: Sticky Product Photography */}
        <div className="lg:sticky lg:top-24 lg:col-span-7">
          <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-100 aspect-[4/3]">
            {!imgError && product.image ? (
              <img
                src={product.image}
                alt={product.imageAlt || product.name}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-8 text-zinc-500">
                <Package className="h-10 w-10 text-zinc-400" aria-hidden="true" />
                <span className="font-serif text-base text-zinc-700">
                  {product.name}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Contiguous Purchase Details */}
        <div className="lg:col-span-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <span>{product.category}</span>
            <span aria-hidden="true">·</span>
            <span>{product.origin}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {product.rating.toFixed(1)} / 5 ({product.reviewCount} reviews)
            </span>
          </div>

          <h1 className="mt-2 font-serif text-3xl font-semibold leading-tight text-zinc-950">
            {product.name}
          </h1>

          <div className="mt-4 flex items-baseline gap-3">
            <span className="text-2xl font-semibold text-zinc-950 tabular-nums">
              {formatINR(product.price)}
            </span>
            {product.compareAtPrice && product.compareAtPrice > product.price && (
              <span className="text-sm text-zinc-400 line-through tabular-nums">
                {formatINR(product.compareAtPrice)}
              </span>
            )}
            <span className="text-xs text-zinc-500">
              Inclusive of all taxes · {product.inStock ? 'In Stock' : 'Out of Stock'}
            </span>
          </div>

          <p className="mt-5 text-sm leading-relaxed text-zinc-600">
            {product.description}
          </p>

          {/* Variant Selector */}
          {product.variants.length > 0 && (
            <div className="mt-6">
              <p className="text-xs font-semibold text-zinc-900">
                Select Edition / Size
              </p>
              <div
                role="group"
                aria-label="Select product variant"
                className="mt-2.5 flex flex-wrap gap-2"
              >
                {product.variants.map((variant) => {
                  const selected = selectedVariant === variant;
                  return (
                    <button
                      key={variant}
                      type="button"
                      onClick={() => setSelectedVariant(variant)}
                      aria-pressed={selected}
                      className={`min-h-[44px] rounded-lg border px-4 py-2 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 ${
                        selected
                          ? `${palette.borderAccent} ${palette.softBg} ${palette.softText}`
                          : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                      }`}
                    >
                      {variant}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity & Buy Actions */}
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-white">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="flex h-11 w-11 items-center justify-center text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
              <span
                aria-live="polite"
                className="min-w-[40px] text-center text-sm font-semibold text-zinc-900 tabular-nums"
              >
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                aria-label="Increase quantity"
                className="flex h-11 w-11 items-center justify-center text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleAdd}
              disabled={!product.inStock}
              className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 ${
                addedFeedback ? 'bg-emerald-700 text-white' : palette.primary
              }`}
            >
              {addedFeedback ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Added to Cart</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Add to Cart · {formatINR(product.price * quantity)}
                  </span>
                </>
              )}
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-3">
            <a
              href={quickWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-800 transition-colors hover:border-zinc-900 hover:text-zinc-950"
            >
              <span>Order Direct on WhatsApp</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            {addedFeedback && (
              <button
                type="button"
                onClick={() => onNavigate('cart')}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-zinc-900 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white cursor-pointer"
              >
                View Cart
              </button>
            )}
          </div>

          {/* Specifications */}
          <dl className="mt-8 space-y-4 border-t border-zinc-200 pt-6 text-sm">
            <div>
              <dt className="font-semibold text-zinc-900">Dimensions &amp; Capacity</dt>
              <dd className="mt-1 text-zinc-600">{product.dimensions}</dd>
            </div>
            <div>
              <dt className="font-semibold text-zinc-900">Material &amp; Origin</dt>
              <dd className="mt-1 text-zinc-600">
                {product.material} · Crafted in {product.origin}
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-zinc-900">Care Instructions</dt>
              <dd className="mt-1 text-zinc-600">{product.care}</dd>
            </div>
            <div>
              <dt className="font-semibold text-zinc-900">Shipping &amp; Payments</dt>
              <dd className="mt-1 text-zinc-600">
                Dispatches within 24–48 hrs. Free Pan-India shipping above{' '}
                {formatINR(store.freeShippingThreshold)}. UPI ({store.upiId}) and Cash on
                Delivery available.
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Customer Reviews */}
      <div className="mt-16 border-t border-zinc-200 pt-12">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-2xl font-semibold text-zinc-950">
            Verified Buyer Reviews
          </h2>
          <p className="text-sm text-zinc-500 tabular-nums">
            {product.rating.toFixed(1)} out of 5 · {product.reviewCount} ratings
          </p>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {product.reviews.map((review) => (
            <article
              key={review.id}
              className="rounded-xl border border-zinc-200 bg-white p-6"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                <span className="font-semibold text-zinc-900">
                  {review.author} · {review.city}
                </span>
                <span className="tabular-nums">
                  {review.rating}.0 / 5 · {review.date}
                </span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-zinc-700">
                {review.comment}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
