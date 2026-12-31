export type CraftCategory =
  | 'Ceramics'
  | 'Woodwork'
  | 'Textiles'
  | 'Metalwork'
  | 'Editions';

export type ProductStatus = 'active' | 'draft' | 'archived';

export type VisualKey = 'photo' | 'glaze_sampler' | 'linen_swatch' | 'wood_grain';

export type OrderStatus =
  | 'confirmed'
  | 'crafting'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type PaymentMethod = 'stripe' | 'sandbox' | 'cod';
export type PaymentStatus = 'authorized' | 'pending_cod' | 'paid' | 'refunded';

export const FREE_SHIPPING_THRESHOLD_CENTS = 250000; // ₹2,500 in paise
export const STANDARD_SHIPPING_CENTS = 14900; // ₹149 in paise
export const TAX_RATE = 0.12; // 12% GST
export const STUDIO_ADMIN_EMAIL = 'aadityasaini2022@gmail.com';

export const CATEGORIES: CraftCategory[] = [
  'Ceramics',
  'Woodwork',
  'Textiles',
  'Metalwork',
  'Editions',
];

export const ORDER_STAGES: {
  key: Exclude<OrderStatus, 'cancelled'>;
  label: string;
  description: string;
}[] = [
  {
    key: 'confirmed',
    label: 'Confirmed',
    description: 'Order received and assigned to studio queue.',
  },
  {
    key: 'crafting',
    label: 'In Studio',
    description: 'Artisan preparing, inspecting, or finishing piece.',
  },
  {
    key: 'packed',
    label: 'Packed',
    description: 'Wrapped in archival paper and crated for transit.',
  },
  {
    key: 'shipped',
    label: 'In Transit',
    description: 'Dispatched with insured carrier tracking.',
  },
  {
    key: 'delivered',
    label: 'Delivered',
    description: 'Signed and delivered to recipient address.',
  },
];

export interface Product {
  id: string;
  sku: string;
  title: string;
  category: CraftCategory;
  makerName: string;
  origin: string;
  description: string;
  materials: string;
  dimensions: string;
  priceCents: number;
  stock: number;
  lowStockThreshold: number;
  leadTime: string;
  imageUrl: string;
  visualKey: VisualKey;
  editionLabel: string;
  status: ProductStatus;
  featured: boolean;
  ownerId: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface Review {
  id: string;
  productId: string;
  authorId: string;
  authorName: string;
  rating: number;
  title: string;
  body: string;
  verifiedPurchase: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface OrderItem {
  productId: string;
  sku: string;
  title: string;
  category: CraftCategory;
  priceCents: number;
  quantity: number;
  imageUrl: string;
  visualKey: VisualKey;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  phone: string;
  shippingAddress: string;
  postalCode: string;
  items: OrderItem[];
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference: string;
  status: OrderStatus;
  carrier: string;
  trackingCode: string;
  estimatedDelivery: string;
  notes: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface TrackingSnapshot {
  orderNumber: string;
  orderId: string;
  customerId: string;
  status: OrderStatus;
  itemCount: number;
  totalCents: number;
  carrier: string;
  trackingCode: string;
  estimatedDelivery: string;
  itemSummaries: string[];
  createdAt: unknown;
  updatedAt: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  defaultPhone: string;
  defaultAddress: string;
  defaultPostalCode: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface PaymentConfig {
  mode: 'stripe' | 'sandbox';
  stripeConfigured: boolean;
  publishableKey: string | null;
  freeShippingThresholdCents: number;
  standardShippingCents: number;
  taxRate: number;
}

// Validation constants mirrored verbatim from firebase-blueprint.json
export const VALIDATION = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  skuPattern: /^[A-Z0-9-]+$/,
  orderNumberPattern: /^KL-[0-9]{4}-[A-Z0-9]{4,8}$/,
  maxTitle: 120,
  maxDescription: 1500,
  maxReviewTitle: 100,
  maxReviewBody: 1200,
  maxAddress: 300,
  maxNotes: 400,
  maxItemsPerOrder: 20,
};

export function formatMoney(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
  }).format(rupees);
}

export function formatTimestamp(value: unknown): string {
  if (!value) return 'Just now';
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toLocaleDateString('en-IN', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  if (value instanceof Date) {
    return value.toLocaleDateString('en-IN', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('en-IN', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
  }
  return 'Recent';
}

export function sanitizeImageUrl(url: string): string {
  if (!url) return '';
  if (url.startsWith('/src/assets/')) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function computeOrderTotals(subtotalCents: number) {
  const safeSubtotal = Math.max(0, Math.round(subtotalCents));
  const shippingCents =
    safeSubtotal === 0 || safeSubtotal >= FREE_SHIPPING_THRESHOLD_CENTS
      ? 0
      : STANDARD_SHIPPING_CENTS;
  const taxCents = Math.round(safeSubtotal * TAX_RATE);
  const totalCents = safeSubtotal + shippingCents + taxCents;
  return { subtotalCents: safeSubtotal, shippingCents, taxCents, totalCents };
}

export function generateOrderNumber(): string {
  const year = new Date().getFullYear();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < bytes.length; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `KL-${year}-${suffix}`;
}
