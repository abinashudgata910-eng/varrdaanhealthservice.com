import {
  CartItem,
  CheckoutFormData,
  CheckoutValidationErrors,
  OrderItemSnapshot,
  Product,
  StoreConfig,
} from '../types/store';

export function formatINR(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₹${safeAmount.toLocaleString('en-IN')}`;
}

export function addItemToCart(
  cart: CartItem[],
  productId: string,
  variant: string,
  quantity = 1
): CartItem[] {
  const qty = Math.max(1, Math.floor(quantity));
  const existingIndex = cart.findIndex(
    (item) => item.productId === productId && item.variant === variant
  );
  if (existingIndex >= 0) {
    return cart.map((item, idx) =>
      idx === existingIndex ? { ...item, quantity: item.quantity + qty } : item
    );
  }
  return [...cart, { productId, variant, quantity: qty }];
}

export function updateCartItemQuantity(
  cart: CartItem[],
  productId: string,
  variant: string,
  nextQuantity: number
): CartItem[] {
  if (nextQuantity <= 0) {
    return removeCartItem(cart, productId, variant);
  }
  return cart.map((item) =>
    item.productId === productId && item.variant === variant
      ? { ...item, quantity: Math.floor(nextQuantity) }
      : item
  );
}

export function removeCartItem(
  cart: CartItem[],
  productId: string,
  variant: string
): CartItem[] {
  return cart.filter(
    (item) => !(item.productId === productId && item.variant === variant)
  );
}

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  shipping: number;
  freeShippingRemaining: number;
  grandTotal: number;
  snapshots: OrderItemSnapshot[];
}

export function calculateCartTotals(
  cart: CartItem[],
  products: Product[],
  freeShippingThreshold: number,
  shippingFee: number
): CartTotals {
  const productMap = new Map(products.map((p) => [p.id, p]));
  const snapshots: OrderItemSnapshot[] = [];
  let subtotal = 0;
  let itemCount = 0;

  for (const entry of cart) {
    const product = productMap.get(entry.productId);
    if (!product || entry.quantity <= 0) continue;
    const lineTotal = product.price * entry.quantity;
    subtotal += lineTotal;
    itemCount += entry.quantity;
    snapshots.push({
      productId: product.id,
      name: product.name,
      variant: entry.variant,
      price: product.price,
      quantity: entry.quantity,
      lineTotal,
    });
  }

  const threshold = Math.max(0, freeShippingThreshold);
  const fee = Math.max(0, shippingFee);
  const qualifiesForFreeShipping = subtotal === 0 || threshold === 0 || subtotal >= threshold;
  const shipping = qualifiesForFreeShipping ? 0 : fee;
  const freeShippingRemaining =
    subtotal === 0 || threshold === 0 ? 0 : Math.max(0, threshold - subtotal);

  return {
    itemCount,
    subtotal,
    shipping,
    freeShippingRemaining,
    grandTotal: subtotal + shipping,
    snapshots,
  };
}

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function validateCheckoutForm(data: CheckoutFormData): CheckoutValidationErrors {
  const errors: CheckoutValidationErrors = {};

  if (!data.fullName.trim() || data.fullName.trim().length < 2) {
    errors.fullName = 'Please enter your full name (at least 2 characters).';
  }

  const normalizedPhone = normalizeIndianPhone(data.phone);
  if (!/^[6-9]\d{9}$/.test(normalizedPhone)) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number (starting with 6–9).';
  }

  if (!data.address.trim() || data.address.trim().length < 10) {
    errors.address = 'Please enter your complete street address and house/flat number.';
  }

  if (!data.city.trim() || data.city.trim().length < 2) {
    errors.city = 'Please enter your city and state.';
  }

  if (!/^[1-9]\d{5}$/.test(data.pincode.trim())) {
    errors.pincode = 'Enter a valid 6-digit Indian PIN code.';
  }

  return errors;
}

export function hasValidationErrors(errors: CheckoutValidationErrors): boolean {
  return Object.keys(errors).length > 0;
}

export function generateOrderId(): string {
  const randomPart = Math.floor(1000 + Math.random() * 9000);
  return `ORD-${randomPart}`;
}

export function buildWhatsAppOrderMessage(
  store: StoreConfig,
  items: OrderItemSnapshot[],
  totals: { subtotal: number; shipping: number; grandTotal: number },
  customer: CheckoutFormData,
  orderId: string
): string {
  const paymentLabel =
    customer.paymentMethod === 'upi'
      ? `UPI (${store.upiId})`
      : customer.paymentMethod === 'cod'
        ? 'Cash on Delivery (COD)'
        : 'Confirm on WhatsApp';

  const lines = [
    `Namaste ${store.name} team!`,
    `New Order: ${orderId}`,
    '',
    'Items:',
    ...items.map(
      (item, index) =>
        `${index + 1}. ${item.name} (${item.variant}) × ${item.quantity} = ${formatINR(item.lineTotal)}`
    ),
    '',
    `Subtotal: ${formatINR(totals.subtotal)}`,
    `Shipping: ${totals.shipping === 0 ? 'FREE' : formatINR(totals.shipping)}`,
    `Total Payable: ${formatINR(totals.grandTotal)}`,
    `Payment Method: ${paymentLabel}`,
    '',
    'Delivery Details:',
    `Name: ${customer.fullName.trim()}`,
    `Phone: ${customer.phone.trim()}`,
    `Address: ${customer.address.trim()}, ${customer.city.trim()} - ${customer.pincode.trim()}`,
  ];

  if (customer.notes.trim()) {
    lines.push(`Note: ${customer.notes.trim()}`);
  }

  return lines.join('\n');
}

export function buildWhatsAppUrl(whatsappNumber: string, message: string): string {
  const cleanNumber = whatsappNumber.replace(/\D/g, '') || '919820411289';
  return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(message)}`;
}

export function buildUpiUri(
  upiId: string,
  storeName: string,
  amount: number,
  orderId: string
): string {
  const safeAmount = Math.max(1, Math.round(amount));
  const params = new URLSearchParams({
    pa: upiId.trim() || 'store@upi',
    pn: storeName.trim() || 'Online Store',
    am: String(safeAmount),
    cu: 'INR',
    tn: `Order ${orderId}`,
  });
  return `upi://pay?${params.toString()}`;
}
