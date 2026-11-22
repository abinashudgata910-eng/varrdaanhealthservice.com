import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PRODUCTS, DEFAULT_STORE_CONFIG } from '../data/defaultStore';
import {
  addItemToCart,
  buildUpiUri,
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  calculateCartTotals,
  formatINR,
  hasValidationErrors,
  removeCartItem,
  updateCartItemQuantity,
  validateCheckoutForm,
} from './commerce';

test('formatINR formats Indian rupee currency with en-IN grouping', () => {
  assert.equal(formatINR(950), '₹950');
  assert.equal(formatINR(1850), '₹1,850');
  assert.equal(formatINR(125000), '₹1,25,000');
});

test('cart operations add, merge variants, update quantity, and remove items cleanly', () => {
  let cart = addItemToCart([], '1', '6-Seater (72 in)', 1);
  assert.equal(cart.length, 1);
  assert.equal(cart[0].quantity, 1);

  cart = addItemToCart(cart, '1', '6-Seater (72 in)', 2);
  assert.equal(cart.length, 1);
  assert.equal(cart[0].quantity, 3);

  cart = addItemToCart(cart, '1', '8-Seater (90 in)', 1);
  assert.equal(cart.length, 2);

  cart = updateCartItemQuantity(cart, '1', '6-Seater (72 in)', 1);
  assert.equal(cart[0].quantity, 1);

  cart = updateCartItemQuantity(cart, '1', '6-Seater (72 in)', 0);
  assert.equal(cart.length, 1);

  cart = removeCartItem(cart, '1', '8-Seater (90 in)');
  assert.equal(cart.length, 0);
});

test('calculateCartTotals computes shipping fee below threshold and free shipping above', () => {
  const below = calculateCartTotals(
    [{ productId: '5', variant: 'Sandalwood & Moss (225 g)', quantity: 1 }],
    DEFAULT_PRODUCTS,
    2000,
    99
  );
  assert.equal(below.subtotal, 950);
  assert.equal(below.shipping, 99);
  assert.equal(below.freeShippingRemaining, 1050);
  assert.equal(below.grandTotal, 1049);

  const above = calculateCartTotals(
    [{ productId: '2', variant: '3–4 Cup Set + Dabara', quantity: 1 }],
    DEFAULT_PRODUCTS,
    2000,
    99
  );
  assert.equal(above.subtotal, 2150);
  assert.equal(above.shipping, 0);
  assert.equal(above.freeShippingRemaining, 0);
  assert.equal(above.grandTotal, 2150);
});

test('validateCheckoutForm enforces required Indian customer fields strictly', () => {
  const invalid = validateCheckoutForm({
    fullName: 'A',
    phone: '12345',
    address: 'Short',
    city: '',
    pincode: '01234',
    notes: '',
    paymentMethod: 'upi',
  });
  assert.equal(hasValidationErrors(invalid), true);
  assert.ok(invalid.fullName);
  assert.ok(invalid.phone);
  assert.ok(invalid.address);
  assert.ok(invalid.city);
  assert.ok(invalid.pincode);

  const valid = validateCheckoutForm({
    fullName: 'Meera Nair',
    phone: '+91 98204 11289',
    address: '42 Indiranagar 12th Main, HAL 2nd Stage',
    city: 'Bengaluru, Karnataka',
    pincode: '560038',
    notes: 'Leave at reception',
    paymentMethod: 'whatsapp',
  });
  assert.equal(hasValidationErrors(valid), false);
});

test('WhatsApp order message and UPI URI include store config and itemized INR totals', () => {
  const totals = calculateCartTotals(
    [{ productId: '1', variant: '6-Seater (72 in)', quantity: 2 }],
    DEFAULT_PRODUCTS,
    2000,
    99
  );
  const msg = buildWhatsAppOrderMessage(
    DEFAULT_STORE_CONFIG,
    totals.snapshots,
    totals,
    {
      fullName: 'Rohan Deshmukh',
      phone: '9876543210',
      address: '14 Baner Road, Near Balewadi High Street',
      city: 'Pune',
      pincode: '411045',
      notes: 'Gift wrap',
      paymentMethod: 'upi',
    },
    'ORD-4821'
  );
  assert.match(msg, /ORD-4821/);
  assert.match(msg, /Bagru Indigo Block-Print Runner/);
  assert.match(msg, /₹2,900/);
  assert.match(msg, /aangancraft@okaxis/);

  const url = buildWhatsAppUrl(DEFAULT_STORE_CONFIG.whatsappNumber, msg);
  assert.ok(url.startsWith('https://wa.me/919820411289?text='));

  const upiUri = buildUpiUri('aangancraft@okaxis', 'Aangan Craft', 2900, 'ORD-4821');
  assert.ok(upiUri.startsWith('upi://pay?'));
  assert.match(upiUri, /pa=aangancraft%40okaxis/);
  assert.match(upiUri, /am=2900/);
  assert.match(upiUri, /cu=INR/);
});
