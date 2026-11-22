import { FormEvent, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import {
  AccentPalette,
  CartItem,
  CheckoutFormData,
  CheckoutValidationErrors,
  OrderConfirmation,
  PageId,
  PaymentMethod,
  Product,
  StoreConfig,
} from '../types/store';
import {
  buildUpiUri,
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  calculateCartTotals,
  formatINR,
  generateOrderId,
  hasValidationErrors,
  validateCheckoutForm,
} from '../utils/commerce';
import { UpiQrCode } from './UpiQrCode';

interface CartPageProps {
  cart: CartItem[];
  products: Product[];
  store: StoreConfig;
  palette: AccentPalette;
  onUpdateQuantity: (productId: string, variant: string, quantity: number) => void;
  onRemoveItem: (productId: string, variant: string) => void;
  onClearCart: () => void;
  onNavigate: (page: PageId) => void;
}

const INITIAL_FORM: CheckoutFormData = {
  fullName: '',
  phone: '',
  address: '',
  city: '',
  pincode: '',
  notes: '',
  paymentMethod: 'upi',
};

export function CartPage({
  cart,
  products,
  store,
  palette,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onNavigate,
}: CartPageProps) {
  const [formData, setFormData] = useState<CheckoutFormData>(INITIAL_FORM);
  const [errors, setErrors] = useState<CheckoutValidationErrors>({});
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedOrder, setCopiedOrder] = useState(false);
  const [confirmation, setConfirmation] = useState<OrderConfirmation | null>(null);

  const totals = calculateCartTotals(
    cart,
    products,
    store.freeShippingThreshold,
    store.shippingFee
  );

  const productMap = new Map(products.map((p) => [p.id, p]));
  const previewUpiUri = buildUpiUri(
    store.upiId,
    store.name,
    totals.grandTotal || 1,
    'CHECKOUT'
  );

  const handleCopyUpi = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(store.upiId).catch(() => {});
    }
    setCopiedUpi(true);
    window.setTimeout(() => setCopiedUpi(false), 1600);
  };

  const handleFieldChange = (
    field: keyof CheckoutFormData,
    value: string
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (field in errors) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const validationErrors = validateCheckoutForm(formData);
    if (hasValidationErrors(validationErrors)) {
      setErrors(validationErrors);
      return;
    }

    const orderId = generateOrderId();
    const whatsappMessage = buildWhatsAppOrderMessage(
      store,
      totals.snapshots,
      totals,
      formData,
      orderId
    );
    const whatsappUrl = buildWhatsAppUrl(store.whatsappNumber, whatsappMessage);

    setConfirmation({
      orderId,
      createdAt: new Date().toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
      customer: { ...formData },
      items: totals.snapshots,
      subtotal: totals.subtotal,
      shipping: totals.shipping,
      grandTotal: totals.grandTotal,
      whatsappMessage,
      whatsappUrl,
    });
    onClearCart();
  };

  const handleCopyOrderMessage = (message: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(message).catch(() => {});
    }
    setCopiedOrder(true);
    window.setTimeout(() => setCopiedOrder(false), 1800);
  };

  if (confirmation) {
    return (
      <section className="mx-auto max-w-[900px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <CheckCircle2
              className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700"
              aria-hidden="true"
            />
            <div>
              <p className="text-xs font-medium text-emerald-700">
                Order #{confirmation.orderId} Recorded · {confirmation.createdAt}
              </p>
              <h1 className="mt-1 font-serif text-3xl font-semibold text-zinc-950">
                Thank you, {confirmation.customer.fullName}
              </h1>
              <p className="mt-2 text-sm text-zinc-600">
                Your order summary is ready. Send the pre-filled WhatsApp message below to
                our team so we can dispatch your order immediately.
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-6 border-t border-zinc-200 pt-6 md:grid-cols-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">Order Receipt</h2>
              <ul className="mt-3 space-y-2 text-sm text-zinc-700">
                {confirmation.items.map((item) => (
                  <li
                    key={`${item.productId}-${item.variant}`}
                    className="flex justify-between gap-4"
                  >
                    <span>
                      {item.name} ({item.variant}) × {item.quantity}
                    </span>
                    <span className="font-medium tabular-nums">
                      {formatINR(item.lineTotal)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 space-y-1.5 border-t border-zinc-200 pt-3 text-sm">
                <div className="flex justify-between text-zinc-600">
                  <span>Shipping</span>
                  <span className="tabular-nums">
                    {confirmation.shipping === 0
                      ? 'FREE'
                      : formatINR(confirmation.shipping)}
                  </span>
                </div>
                <div className="flex justify-between text-base font-semibold text-zinc-950">
                  <span>Total Payable</span>
                  <span className="tabular-nums">
                    {formatINR(confirmation.grandTotal)}
                  </span>
                </div>
              </div>
              <div className="mt-4 text-xs text-zinc-600">
                <p className="font-semibold text-zinc-900">Delivering to:</p>
                <p className="mt-1">
                  {confirmation.customer.address}, {confirmation.customer.city} –{' '}
                  {confirmation.customer.pincode}
                </p>
                <p className="mt-0.5">Phone: {confirmation.customer.phone}</p>
              </div>
            </div>

            <div>
              <h2 className="text-sm font-semibold text-zinc-900">
                Pre-filled WhatsApp Order Message
              </h2>
              <pre className="mt-3 max-h-56 overflow-auto rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs whitespace-pre-wrap text-zinc-700">
                {confirmation.whatsappMessage}
              </pre>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <a
                  href={confirmation.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#15803D] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#166534]"
                >
                  <span>Send Order on WhatsApp</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => handleCopyOrderMessage(confirmation.whatsappMessage)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-800 hover:border-zinc-900 cursor-pointer"
                >
                  {copiedOrder ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      <span>Copy Text</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="mt-8 border-t border-zinc-200 pt-6">
            <button
              type="button"
              onClick={() => {
                setConfirmation(null);
                setFormData(INITIAL_FORM);
                onNavigate('shop');
              }}
              className={`inline-flex min-h-[44px] items-center rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer ${palette.primary}`}
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:px-8">
      <div className="border-b border-zinc-200 pb-6">
        <p className="text-xs font-medium text-zinc-500">
          Saved automatically in your browser · Transparent INR pricing
        </p>
        <h1 className="mt-1 font-serif text-3xl font-semibold text-zinc-950 sm:text-4xl">
          Shopping Cart &amp; Checkout
        </h1>
      </div>

      {totals.snapshots.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-zinc-200 bg-white px-6 py-16 text-center">
          <ShoppingBag
            className="mx-auto h-10 w-10 text-zinc-300"
            aria-hidden="true"
          />
          <h2 className="mt-4 font-serif text-2xl font-semibold text-zinc-900">
            Your cart is currently empty
          </h2>
          <p className="mt-2 text-sm text-zinc-600">
            Explore our handcrafted brassware, stoneware, and Jaipur textiles to begin.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('shop')}
            className={`mt-6 inline-flex min-h-[44px] items-center rounded-lg px-6 py-3 text-sm font-semibold cursor-pointer ${palette.primary}`}
          >
            Browse Collection
          </button>
        </div>
      ) : (
        <div className="mt-8 grid items-start gap-10 lg:grid-cols-12">
          {/* Left: Cart Items & Order Totals */}
          <div className="space-y-6 lg:col-span-7">
            {/* Free Shipping Progress */}
            {store.freeShippingThreshold > 0 && (
              <div className="rounded-xl border border-zinc-200 bg-white p-4">
                <p className="text-sm text-zinc-700 tabular-nums">
                  {totals.freeShippingRemaining > 0 ? (
                    <>
                      Add{' '}
                      <strong className="font-semibold text-zinc-950">
                        {formatINR(totals.freeShippingRemaining)}
                      </strong>{' '}
                      more for free Pan-India shipping.
                    </>
                  ) : (
                    <strong className="font-semibold text-emerald-700">
                      Unlocked: Free Pan-India Shipping on this order.
                    </strong>
                  )}
                </p>
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                  <div
                    className="h-full rounded-full bg-zinc-900 transition-all duration-200"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (totals.subtotal / store.freeShippingThreshold) * 100
                        )
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Itemized List */}
            <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white">
              {totals.snapshots.map((item) => {
                const product = productMap.get(item.productId);
                return (
                  <div
                    key={`${item.productId}-${item.variant}`}
                    className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center"
                  >
                    <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg bg-zinc-100">
                      {product?.image && (
                        <img
                          src={product.image}
                          alt={product.imageAlt}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h2 className="font-serif text-base font-semibold text-zinc-900">
                        {item.name}
                      </h2>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {item.variant} · {formatINR(item.price)} each
                      </p>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-white">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQuantity(
                                item.productId,
                                item.variant,
                                item.quantity - 1
                              )
                            }
                            aria-label={`Decrease quantity of ${item.name}`}
                            className="flex h-11 w-11 items-center justify-center text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                          >
                            <Minus className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <span className="min-w-[36px] text-center text-sm font-semibold text-zinc-900 tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQuantity(
                                item.productId,
                                item.variant,
                                item.quantity + 1
                              )
                            }
                            aria-label={`Increase quantity of ${item.name}`}
                            className="flex h-11 w-11 items-center justify-center text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="flex items-center gap-4">
                          <span className="text-base font-semibold text-zinc-950 tabular-nums">
                            {formatINR(item.lineTotal)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.productId, item.variant)}
                            aria-label={`Remove ${item.name} from cart`}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Summary Totals */}
            <div className="rounded-xl border border-zinc-200 bg-white p-5">
              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between text-zinc-600">
                  <span>Subtotal ({totals.itemCount} items)</span>
                  <span className="font-medium text-zinc-900 tabular-nums">
                    {formatINR(totals.subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-zinc-600">
                  <span>Pan-India Shipping</span>
                  <span className="font-medium text-zinc-900 tabular-nums">
                    {totals.shipping === 0 ? 'FREE' : formatINR(totals.shipping)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-zinc-200 pt-3 text-base font-semibold text-zinc-950">
                  <span>Total Payable</span>
                  <span className="tabular-nums">{formatINR(totals.grandTotal)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Indian Checkout Form (UPI / COD / WhatsApp) */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 lg:col-span-5">
            <h2 className="font-serif text-2xl font-semibold text-zinc-950">
              Delivery &amp; Payment
            </h2>
            <p className="mt-1 text-sm text-zinc-600">
              Complete your shipping details to place your order via UPI, COD, or
              WhatsApp.
            </p>

            {/* Payment Method Selector */}
            <div className="mt-5">
              <p className="text-xs font-semibold text-zinc-900">Payment Method</p>
              <div
                role="group"
                aria-label="Choose payment method"
                className="mt-2 grid grid-cols-3 gap-2"
              >
                {(
                  [
                    ['upi', 'UPI / QR'],
                    ['cod', 'Cash on Delivery'],
                    ['whatsapp', 'WhatsApp Order'],
                  ] as [PaymentMethod, string][]
                ).map(([method, label]) => {
                  const selected = formData.paymentMethod === method;
                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => handleFieldChange('paymentMethod', method)}
                      aria-pressed={selected}
                      className={`min-h-[44px] rounded-lg border px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        selected
                          ? `${palette.borderAccent} ${palette.softBg} ${palette.softText}`
                          : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Conditional Payment Info Panel */}
            {formData.paymentMethod === 'upi' && (
              <div className="mt-4 rounded-xl bg-zinc-50 p-4">
                <UpiQrCode
                  upiUri={previewUpiUri}
                  upiId={store.upiId}
                  amountLabel={formatINR(totals.grandTotal)}
                />
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 hover:border-zinc-900 cursor-pointer"
                >
                  {copiedUpi ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                      <span>Copied UPI ID: {store.upiId}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      <span>Copy UPI ID ({store.upiId})</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {formData.paymentMethod === 'cod' && (
              <p className="mt-4 rounded-xl bg-zinc-50 p-3.5 text-xs leading-relaxed text-zinc-600">
                Pay <strong className="text-zinc-900">{formatINR(totals.grandTotal)}</strong>{' '}
                in cash or UPI at your doorstep upon delivery. Our team confirms COD
                orders via a quick WhatsApp message.
              </p>
            )}

            {formData.paymentMethod === 'whatsapp' && (
              <p className="mt-4 rounded-xl bg-zinc-50 p-3.5 text-xs leading-relaxed text-zinc-600">
                We will generate a complete pre-filled WhatsApp order message with your
                cart items, INR total, and delivery address so you can finalize directly
                with our studio.
              </p>
            )}

            {/* Delivery Form */}
            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="checkout-name"
                  className="block text-xs font-semibold text-zinc-800"
                >
                  Full Name *
                </label>
                <input
                  id="checkout-name"
                  type="text"
                  value={formData.fullName}
                  onChange={(e) => handleFieldChange('fullName', e.target.value)}
                  placeholder="e.g., Meera Nair"
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-200 bg-white px-3.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                />
                {errors.fullName && (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    {errors.fullName}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="checkout-phone"
                  className="block text-xs font-semibold text-zinc-800"
                >
                  Indian Mobile Number (WhatsApp) *
                </label>
                <input
                  id="checkout-phone"
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => handleFieldChange('phone', e.target.value)}
                  placeholder="e.g., 9820411289"
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-200 bg-white px-3.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                />
                {errors.phone && (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    {errors.phone}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="checkout-address"
                  className="block text-xs font-semibold text-zinc-800"
                >
                  Full Delivery Address *
                </label>
                <textarea
                  id="checkout-address"
                  rows={3}
                  value={formData.address}
                  onChange={(e) => handleFieldChange('address', e.target.value)}
                  placeholder="Flat / House No., Building, Street, Landmark"
                  className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white p-3 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                />
                {errors.address && (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    {errors.address}
                  </p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="checkout-city"
                    className="block text-xs font-semibold text-zinc-800"
                  >
                    City &amp; State *
                  </label>
                  <input
                    id="checkout-city"
                    type="text"
                    value={formData.city}
                    onChange={(e) => handleFieldChange('city', e.target.value)}
                    placeholder="e.g., Bengaluru, KA"
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-200 bg-white px-3.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                  />
                  {errors.city && (
                    <p role="alert" className="mt-1 text-xs text-red-700">
                      {errors.city}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-pincode"
                    className="block text-xs font-semibold text-zinc-800"
                  >
                    PIN Code (6 digits) *
                  </label>
                  <input
                    id="checkout-pincode"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={formData.pincode}
                    onChange={(e) => handleFieldChange('pincode', e.target.value)}
                    placeholder="e.g., 560038"
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-200 bg-white px-3.5 text-sm text-zinc-900 tabular-nums focus:border-zinc-900 focus:outline-none"
                  />
                  {errors.pincode && (
                    <p role="alert" className="mt-1 text-xs text-red-700">
                      {errors.pincode}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="checkout-notes"
                  className="block text-xs font-semibold text-zinc-800"
                >
                  Delivery / Gift Note (Optional)
                </label>
                <input
                  id="checkout-notes"
                  type="text"
                  value={formData.notes}
                  onChange={(e) => handleFieldChange('notes', e.target.value)}
                  placeholder="e.g., Include gift card"
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-200 bg-white px-3.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className={`mt-2 inline-flex min-h-[48px] w-full items-center justify-center rounded-lg px-6 py-3 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 ${palette.primary}`}
              >
                Confirm Order · {formatINR(totals.grandTotal)}
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
