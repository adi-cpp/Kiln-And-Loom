import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
  onSnapshot,
} from 'firebase/firestore';
import { INITIAL_DEMO_REVIEWS, STUDIO_CATALOG } from './catalog';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  computeOrderTotals,
  type CraftCategory,
  type Order,
  type OrderItem,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type Product,
  type ProductStatus,
  type Review,
  type TrackingSnapshot,
  type UserProfile,
  VALIDATION,
  type VisualKey,
} from '../types/store';

function clampString(input: string, maxLength: number): string {
  return input.trim().slice(0, maxLength);
}

export async function fetchProducts(includeDrafts = false): Promise<Product[]> {
  const path = 'products';
  try {
    const q = includeDrafts
      ? query(collection(db, path), orderBy('updatedAt', 'desc'), limit(50))
      : query(
          collection(db, path),
          where('status', '==', 'active'),
          limit(50),
        );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Product, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchProductReviews(productId: string): Promise<Review[]> {
  const path = `products/${productId}/reviews`;
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(40),
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Review, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function checkCatalogSeeded(): Promise<boolean> {
  const path = 'meta/seeded';
  try {
    const snap = await getDoc(doc(db, 'meta', 'seeded'));
    return snap.exists() && snap.data()?.seeded === true;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function seedStudioCatalog(adminUid: string): Promise<void> {
  try {
    const sentinelRef = doc(db, 'meta', 'seeded');
    const existingSentinel = await getDoc(sentinelRef);
    if (existingSentinel.exists() && existingSentinel.data()?.seeded === true) {
      return;
    }

    const batch = writeBatch(db);
    for (const item of STUDIO_CATALOG) {
      const ref = doc(db, 'products', item.id);
      batch.set(ref, {
        sku: item.sku,
        title: item.title,
        category: item.category,
        makerName: item.makerName,
        origin: item.origin,
        description: item.description,
        materials: item.materials,
        dimensions: item.dimensions,
        priceCents: item.priceCents,
        stock: item.stock,
        lowStockThreshold: item.lowStockThreshold,
        leadTime: item.leadTime,
        imageUrl: item.imageUrl,
        visualKey: item.visualKey,
        editionLabel: item.editionLabel,
        status: item.status,
        featured: item.featured,
        ownerId: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(sentinelRef, {
      seeded: true,
      seededBy: adminUid,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    // Seed starter verified reviews in a second small batch
    const reviewBatch = writeBatch(db);
    INITIAL_DEMO_REVIEWS.forEach((rev, index) => {
      const revRef = doc(db, `products/${rev.productId}/reviews`, `studio-rev-${index + 1}`);
      reviewBatch.set(revRef, {
        productId: rev.productId,
        authorId: adminUid,
        authorName: rev.authorName,
        rating: rev.rating,
        title: rev.title,
        body: rev.body,
        verifiedPurchase: rev.verifiedPurchase,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await reviewBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

export async function syncIndiaCatalog(adminUid: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const item of STUDIO_CATALOG) {
      const ref = doc(db, 'products', item.id);
      const snap = await getDoc(ref);
      const editableFields = {
        sku: item.sku,
        title: item.title,
        category: item.category,
        makerName: item.makerName,
        origin: item.origin,
        description: item.description,
        materials: item.materials,
        dimensions: item.dimensions,
        priceCents: item.priceCents,
        stock: item.stock,
        lowStockThreshold: item.lowStockThreshold,
        leadTime: item.leadTime,
        imageUrl: item.imageUrl,
        visualKey: item.visualKey,
        editionLabel: item.editionLabel,
        status: item.status,
        featured: item.featured,
        updatedAt: serverTimestamp(),
      };
      if (snap.exists()) {
        batch.update(ref, editableFields);
      } else {
        batch.set(ref, {
          ...editableFields,
          ownerId: adminUid,
          createdAt: serverTimestamp(),
        });
      }
    }

    const sentinelRef = doc(db, 'meta', 'seeded');
    const sentinelSnap = await getDoc(sentinelRef);
    if (sentinelSnap.exists()) {
      batch.update(sentinelRef, {
        seeded: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(sentinelRef, {
        seeded: true,
        seededBy: adminUid,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    const reviewBatch = writeBatch(db);
    for (let index = 0; index < INITIAL_DEMO_REVIEWS.length; index++) {
      const rev = INITIAL_DEMO_REVIEWS[index];
      const revRef = doc(db, `products/${rev.productId}/reviews`, `studio-rev-${index + 1}`);
      const revSnap = await getDoc(revRef);
      if (revSnap.exists()) {
        reviewBatch.update(revRef, {
          rating: rev.rating,
          title: rev.title,
          body: rev.body,
          updatedAt: serverTimestamp(),
        });
      } else {
        reviewBatch.set(revRef, {
          productId: rev.productId,
          authorId: adminUid,
          authorName: rev.authorName,
          rating: rev.rating,
          title: rev.title,
          body: rev.body,
          verifiedPurchase: rev.verifiedPurchase,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await reviewBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

export interface SaveProductInput {
  id?: string;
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
}

export async function createProduct(input: SaveProductInput, ownerId: string): Promise<string> {
  const slugBase = input.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const id = `${slugBase || 'craft'}-${Date.now().toString(36)}`;
  const path = `products/${id}`;

  try {
    await setDoc(doc(db, 'products', id), {
      sku: clampString(input.sku.toUpperCase(), 40),
      title: clampString(input.title, VALIDATION.maxTitle),
      category: input.category,
      makerName: clampString(input.makerName, 80),
      origin: clampString(input.origin, 80),
      description: clampString(input.description, VALIDATION.maxDescription),
      materials: clampString(input.materials, 200),
      dimensions: clampString(input.dimensions, 120),
      priceCents: Math.max(100, Math.min(5000000, Math.round(input.priceCents))),
      stock: Math.max(0, Math.min(10000, Math.round(input.stock))),
      lowStockThreshold: Math.max(0, Math.min(500, Math.round(input.lowStockThreshold))),
      leadTime: clampString(input.leadTime, 80),
      imageUrl: clampString(input.imageUrl, 400),
      visualKey: input.visualKey,
      editionLabel: clampString(input.editionLabel, 40),
      status: input.status,
      featured: Boolean(input.featured),
      ownerId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProduct(
  productId: string,
  updates: Partial<SaveProductInput>,
): Promise<void> {
  const path = `products/${productId}`;
  try {
    const cleanPayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.sku !== undefined) cleanPayload.sku = clampString(updates.sku.toUpperCase(), 40);
    if (updates.title !== undefined) cleanPayload.title = clampString(updates.title, VALIDATION.maxTitle);
    if (updates.category !== undefined) cleanPayload.category = updates.category;
    if (updates.makerName !== undefined) cleanPayload.makerName = clampString(updates.makerName, 80);
    if (updates.origin !== undefined) cleanPayload.origin = clampString(updates.origin, 80);
    if (updates.description !== undefined) {
      cleanPayload.description = clampString(updates.description, VALIDATION.maxDescription);
    }
    if (updates.materials !== undefined) cleanPayload.materials = clampString(updates.materials, 200);
    if (updates.dimensions !== undefined) cleanPayload.dimensions = clampString(updates.dimensions, 120);
    if (updates.priceCents !== undefined) {
      cleanPayload.priceCents = Math.max(100, Math.min(5000000, Math.round(updates.priceCents)));
    }
    if (updates.stock !== undefined) {
      cleanPayload.stock = Math.max(0, Math.min(10000, Math.round(updates.stock)));
    }
    if (updates.lowStockThreshold !== undefined) {
      cleanPayload.lowStockThreshold = Math.max(0, Math.min(500, Math.round(updates.lowStockThreshold)));
    }
    if (updates.leadTime !== undefined) cleanPayload.leadTime = clampString(updates.leadTime, 80);
    if (updates.imageUrl !== undefined) cleanPayload.imageUrl = clampString(updates.imageUrl, 400);
    if (updates.visualKey !== undefined) cleanPayload.visualKey = updates.visualKey;
    if (updates.editionLabel !== undefined) cleanPayload.editionLabel = clampString(updates.editionLabel, 40);
    if (updates.status !== undefined) cleanPayload.status = updates.status;
    if (updates.featured !== undefined) cleanPayload.featured = Boolean(updates.featured);

    await updateDoc(doc(db, 'products', productId), cleanPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeProduct(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitReview(input: {
  productId: string;
  authorId: string;
  authorName: string;
  rating: number;
  title: string;
  body: string;
  verifiedPurchase: boolean;
}): Promise<string> {
  const reviewId = `rev-${input.authorId.slice(0, 8)}-${Date.now().toString(36)}`;
  const path = `products/${input.productId}/reviews/${reviewId}`;
  try {
    await setDoc(doc(db, `products/${input.productId}/reviews`, reviewId), {
      productId: input.productId,
      authorId: input.authorId,
      authorName: clampString(input.authorName || 'Collector', 80),
      rating: Math.max(1, Math.min(5, Math.round(input.rating))),
      title: clampString(input.title, VALIDATION.maxReviewTitle),
      body: clampString(input.body, VALIDATION.maxReviewBody),
      verifiedPurchase: Boolean(input.verifiedPurchase),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return reviewId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteReview(productId: string, reviewId: string): Promise<void> {
  const path = `products/${productId}/reviews/${reviewId}`;
  try {
    await deleteDoc(doc(db, `products/${productId}/reviews`, reviewId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface PlaceOrderInput {
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  phone: string;
  shippingAddress: string;
  postalCode: string;
  items: OrderItem[];
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference: string;
  notes: string;
  decrementFirestoreStock: boolean;
}

export async function placeOrderAtomically(input: PlaceOrderInput): Promise<Order> {
  const orderId = input.orderNumber;
  const orderRef = doc(db, 'orders', orderId);
  const trackingRef = doc(db, 'tracking', input.orderNumber);

  const subtotal = input.items.reduce((sum, item) => sum + item.priceCents * item.quantity, 0);
  const totals = computeOrderTotals(subtotal);
  const itemCount = input.items.reduce((sum, item) => sum + item.quantity, 0);
  const estimatedDate = new Date();
  estimatedDate.setDate(estimatedDate.getDate() + 7);
  const estimatedDelivery = estimatedDate.toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const orderDocPayload = {
    orderNumber: input.orderNumber,
    customerId: input.customerId,
    customerName: clampString(input.customerName, 100),
    customerEmail: clampString(input.customerEmail, 120),
    phone: clampString(input.phone, 30),
    shippingAddress: clampString(input.shippingAddress, VALIDATION.maxAddress),
    postalCode: clampString(input.postalCode, 20),
    items: input.items.slice(0, VALIDATION.maxItemsPerOrder),
    subtotalCents: totals.subtotalCents,
    shippingCents: totals.shippingCents,
    taxCents: totals.taxCents,
    totalCents: totals.totalCents,
    paymentMethod: input.paymentMethod,
    paymentStatus: input.paymentStatus,
    paymentReference: clampString(input.paymentReference, 120),
    status: 'confirmed' as OrderStatus,
    carrier: '',
    trackingCode: '',
    estimatedDelivery,
    notes: clampString(input.notes, VALIDATION.maxNotes),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const trackingPayload = {
    orderNumber: input.orderNumber,
    orderId,
    customerId: input.customerId,
    status: 'confirmed' as OrderStatus,
    itemCount,
    totalCents: totals.totalCents,
    carrier: '',
    trackingCode: '',
    estimatedDelivery,
    itemSummaries: input.items
      .slice(0, VALIDATION.maxItemsPerOrder)
      .map((item) => `${item.quantity}x ${item.title}`.slice(0, 120)),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(orderRef, orderDocPayload);
    batch.set(trackingRef, trackingPayload);

    if (input.decrementFirestoreStock) {
      for (const item of input.items) {
        const productRef = doc(db, 'products', item.productId);
        const snap = await getDoc(productRef);
        if (snap.exists()) {
          const currentStock = Number(snap.data()?.stock ?? 0);
          const nextStock = Math.max(0, currentStock - item.quantity);
          if (nextStock < currentStock) {
            batch.update(productRef, {
              stock: nextStock,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
    }

    await batch.commit();
    return {
      id: orderId,
      ...orderDocPayload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
  }
}

export async function fetchCustomerOrders(customerId: string): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(
      collection(db, path),
      where('customerId', '==', customerId),
      limit(40),
    );
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
      .sort((a, b) => {
        const tA = (a.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        const tB = (b.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        return tB - tA;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeAllOrders(
  onData: (orders: Order[]) => void,
): Unsubscribe {
  const path = 'orders';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(60));
  return onSnapshot(
    q,
    (snapshot) => {
      const orders = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Order, 'id'>),
      }));
      onData(orders);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function updateOrderFulfillment(input: {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  carrier: string;
  trackingCode: string;
  estimatedDelivery: string;
}): Promise<void> {
  const orderRef = doc(db, 'orders', input.orderId);
  const trackingRef = doc(db, 'tracking', input.orderNumber);
  try {
    const batch = writeBatch(db);
    batch.update(orderRef, {
      status: input.status,
      paymentStatus: input.paymentStatus,
      carrier: clampString(input.carrier, 80),
      trackingCode: clampString(input.trackingCode, 80),
      estimatedDelivery: clampString(input.estimatedDelivery, 40),
      updatedAt: serverTimestamp(),
    });
    batch.update(trackingRef, {
      status: input.status,
      carrier: clampString(input.carrier, 80),
      trackingCode: clampString(input.trackingCode, 80),
      estimatedDelivery: clampString(input.estimatedDelivery, 40),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${input.orderId}`);
  }
}

export async function lookupTrackingByOrderNumber(
  orderNumber: string,
): Promise<TrackingSnapshot | null> {
  const normalized = orderNumber.trim().toUpperCase();
  if (!VALIDATION.orderNumberPattern.test(normalized)) {
    return null;
  }
  const path = `tracking/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'tracking', normalized));
    if (!snap.exists()) return null;
    return snap.data() as TrackingSnapshot;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(profile: {
  uid: string;
  displayName: string;
  email: string;
  defaultPhone: string;
  defaultAddress: string;
  defaultPostalCode: string;
  isNew: boolean;
}): Promise<void> {
  const path = `users/${profile.uid}`;
  try {
    const ref = doc(db, 'users', profile.uid);
    if (profile.isNew) {
      await setDoc(ref, {
        uid: profile.uid,
        displayName: clampString(profile.displayName || 'Collector', 100),
        email: clampString(profile.email, 120),
        defaultPhone: clampString(profile.defaultPhone, 30),
        defaultAddress: clampString(profile.defaultAddress, VALIDATION.maxAddress),
        defaultPostalCode: clampString(profile.defaultPostalCode, 20),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: clampString(profile.displayName || 'Collector', 100),
        defaultPhone: clampString(profile.defaultPhone, 30),
        defaultAddress: clampString(profile.defaultAddress, VALIDATION.maxAddress),
        defaultPostalCode: clampString(profile.defaultPostalCode, 20),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
