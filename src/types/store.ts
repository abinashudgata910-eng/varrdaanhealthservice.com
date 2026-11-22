export type PageId =
  | 'home'
  | 'shop'
  | 'product'
  | 'cart'
  | 'about'
  | 'contact'
  | 'launch-kit';

export type AccentThemeId = 'indigo' | 'verdigris' | 'noir' | 'ochre';

export interface AccentPalette {
  id: AccentThemeId;
  label: string;
  primary: string;
  primaryHover: string;
  softBg: string;
  softText: string;
  borderAccent: string;
  hexPrimary: string;
  hexHover: string;
  hexSurface: string;
}

export interface ProductReview {
  id: string;
  author: string;
  city: string;
  rating: number;
  date: string;
  comment: string;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  compareAtPrice?: number;
  origin: string;
  shortDescription: string;
  description: string;
  dimensions: string;
  material: string;
  care: string;
  variants: string[];
  inStock: boolean;
  featured: boolean;
  rating: number;
  reviewCount: number;
  image: string;
  imageAlt: string;
  reviews: ProductReview[];
}

export interface CartItem {
  productId: string;
  variant: string;
  quantity: number;
}

export interface StoreConfig {
  name: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  niche: string;
  targetCustomer: string;
  brandVibe: string;
  city: string;
  whatsappNumber: string;
  phoneDisplay: string;
  email: string;
  upiId: string;
  domain: string;
  freeShippingThreshold: number;
  shippingFee: number;
  accentTheme: AccentThemeId;
  paymentMethods: string[];
  mustHaveFeatures: string[];
}

export type PaymentMethod = 'upi' | 'cod' | 'whatsapp';

export interface CheckoutFormData {
  fullName: string;
  phone: string;
  address: string;
  city: string;
  pincode: string;
  notes: string;
  paymentMethod: PaymentMethod;
}

export interface CheckoutValidationErrors {
  fullName?: string;
  phone?: string;
  address?: string;
  city?: string;
  pincode?: string;
}

export interface OrderItemSnapshot {
  productId: string;
  name: string;
  variant: string;
  price: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderConfirmation {
  orderId: string;
  createdAt: string;
  customer: CheckoutFormData;
  items: OrderItemSnapshot[];
  subtotal: number;
  shipping: number;
  grandTotal: number;
  whatsappMessage: string;
  whatsappUrl: string;
}

export interface InterviewOption {
  key: 'A' | 'B' | 'C' | 'D';
  label: string;
  value: string;
}

export interface InterviewQuestion {
  id: string;
  step: number;
  area: string;
  question: string;
  helper: string;
  placeholder: string;
  options: InterviewOption[];
}

export interface StaticFileEntry {
  path: string;
  language: 'html' | 'css' | 'javascript' | 'markdown' | 'text';
  description: string;
  content: string;
}
