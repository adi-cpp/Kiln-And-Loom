import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { useAuth } from './AuthContext';
import { ProductVisual } from './ProductVisual';
import {
  createProduct,
  removeProduct,
  type SaveProductInput,
  seedStudioCatalog,
  subscribeAllOrders,
  syncIndiaCatalog,
  updateOrderFulfillment,
  updateProduct,
} from '../lib/storeService';
import {
  CATEGORIES,
  type CraftCategory,
  formatMoney,
  formatTimestamp,
  type Order,
  type OrderStatus,
  type PaymentStatus,
  type Product,
  type ProductStatus,
  STUDIO_ADMIN_EMAIL,
  type VisualKey,
} from '../types/store';

interface VendorDashboardProps {
  products: Product[];
  isCatalogLive: boolean;
  onRefreshProducts: () => Promise<void>;
}

const EMPTY_FORM: SaveProductInput = {
  sku: '',
  title: '',
  category: 'Ceramics',
  makerName: 'Karigar Studio',
  origin: 'Jaipur, Rajasthan',
  description: '',
  materials: '',
  dimensions: '',
  priceCents: 280000,
  stock: 10,
  lowStockThreshold: 4,
  leadTime: 'Dispatches in 2–4 days via Blue Dart',
  imageUrl: '',
  visualKey: 'glaze_sampler',
  editionLabel: 'Small Batch',
  status: 'active',
  featured: false,
};

export function VendorDashboard({
  products,
  isCatalogLive,
  onRefreshProducts,
}: VendorDashboardProps) {
  const { user, isAdmin, signInWithGoogle, signOut } = useAuth();
  const [tab, setTab] = useState<'inventory' | 'orders'>('inventory');
  const [orders, setOrders] = useState<Order[]>([]);
  const [seeding, setSeeding] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<SaveProductInput>(EMPTY_FORM);
  const [priceRupees, setPriceRupees] = useState('2800');
  const [savingProduct, setSavingProduct] = useState(false);

  const [orderDrafts, setOrderDrafts] = useState<
    Record<
      string,
      {
        status: OrderStatus;
        paymentStatus: PaymentStatus;
        carrier: string;
        trackingCode: string;
        estimatedDelivery: string;
      }
    >
  >({});

  useEffect(() => {
    if (!isAdmin) {
      setOrders([]);
      return;
    }
    const unsub = subscribeAllOrders((nextOrders) => {
      setOrders(nextOrders);
    });
    return () => unsub();
  }, [isAdmin]);

  const metrics = useMemo(() => {
    const activeRevenue = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + o.totalCents, 0);
    const activeOrders = orders.filter(
      (o) => o.status !== 'delivered' && o.status !== 'cancelled',
    ).length;
    const totalUnits = products.reduce((sum, p) => sum + p.stock, 0);
    const lowStockCount = products.filter((p) => p.stock <= p.lowStockThreshold).length;
    return { activeRevenue, activeOrders, totalUnits, lowStockCount };
  }, [orders, products]);

  if (!user || !isAdmin) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20">
        <div className="border border-[#DFDFDA] bg-white p-8 md:p-12 space-y-5">
          <h1 className="font-display text-4xl font-semibold text-[#1A1A19]">
            Vendor Console
          </h1>
          <p className="text-sm text-[#5C5C58] leading-relaxed max-w-xl">
            Manage craft inventory, restock low-quantity editions, and advance customer orders with carrier tracking codes. Sign in with the verified studio vendor account ({STUDIO_ADMIN_EMAIL}) to continue.
          </p>
          {user && !isAdmin && (
            <div className="text-xs text-[#8A2C2C] bg-[#FAF0F0] border border-[#E5C5C5] px-4 py-3">
              Signed in as {user.email}. This account does not have studio vendor permissions.
            </div>
          )}
          <div className="flex flex-wrap gap-3 pt-2">
            {!user ? (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="px-6 py-2.5 bg-[#1F3A52] text-white text-sm font-medium hover:bg-[#172C3F] transition-colors cursor-pointer"
              >
                Sign in with Google
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signOut()}
                className="px-6 py-2.5 border border-[#1A1A19] text-sm font-medium text-[#1A1A19] hover:bg-[#1A1A19] hover:text-white transition-colors cursor-pointer"
              >
                Switch Account
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const openNewProduct = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setPriceRupees('2800');
    setError('');
    setShowForm(true);
  };

  const openEditProduct = (product: Product) => {
    setEditingId(product.id);
    setForm({
      id: product.id,
      sku: product.sku,
      title: product.title,
      category: product.category,
      makerName: product.makerName,
      origin: product.origin,
      description: product.description,
      materials: product.materials,
      dimensions: product.dimensions,
      priceCents: product.priceCents,
      stock: product.stock,
      lowStockThreshold: product.lowStockThreshold,
      leadTime: product.leadTime,
      imageUrl: product.imageUrl,
      visualKey: product.visualKey,
      editionLabel: product.editionLabel,
      status: product.status,
      featured: product.featured,
    });
    setPriceRupees(String(Math.round(product.priceCents / 100)));
    setError('');
    setShowForm(true);
  };

  const handleSeed = async () => {
    setSeeding(true);
    setError('');
    setNotice('');
    try {
      await seedStudioCatalog(user.uid);
      await onRefreshProducts();
      setNotice('Indian craft catalog and collector reviews have been published to Firestore.');
    } catch {
      setError('Failed to initialize the studio catalog.');
    } finally {
      setSeeding(false);
    }
  };

  const handleSyncIndiaCatalog = async () => {
    setSeeding(true);
    setError('');
    setNotice('');
    try {
      await syncIndiaCatalog(user.uid);
      await onRefreshProducts();
      setNotice('Updated catalog listings and reviews with Indian karigar clusters and INR pricing.');
    } catch {
      setError('Failed to update catalog.');
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    const parsedRupees = Number.parseFloat(priceRupees);
    if (!Number.isFinite(parsedRupees) || parsedRupees < 1) {
      setError('Enter a valid price of at least ₹1.');
      return;
    }

    const payload: SaveProductInput = {
      ...form,
      sku: form.sku.trim().toUpperCase(),
      priceCents: Math.round(parsedRupees * 100),
    };

    if (!/^[A-Z0-9-]+$/.test(payload.sku)) {
      setError('SKU must use uppercase letters, numbers, and hyphens only (e.g. CER-BOWL-07).');
      return;
    }

    setSavingProduct(true);
    try {
      if (editingId) {
        await updateProduct(editingId, payload);
        setNotice(`Updated "${payload.title}".`);
      } else {
        await createProduct(payload, user.uid);
        setNotice(`Added "${payload.title}" to studio inventory.`);
      }
      await onRefreshProducts();
      setShowForm(false);
    } catch {
      setError('Could not save product. Verify all required fields and try again.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleQuickStock = async (product: Product, delta: number) => {
    if (!isCatalogLive) {
      setError('Initialize the studio catalog first to persist inventory adjustments.');
      return;
    }
    const nextStock = Math.max(0, Math.min(10000, product.stock + delta));
    try {
      await updateProduct(product.id, { stock: nextStock });
      await onRefreshProducts();
    } catch {
      setError('Could not update stock count.');
    }
  };

  const handleToggleStatus = async (product: Product) => {
    if (!isCatalogLive) return;
    const nextStatus: ProductStatus = product.status === 'active' ? 'draft' : 'active';
    try {
      await updateProduct(product.id, { status: nextStatus });
      await onRefreshProducts();
    } catch {
      setError('Could not update listing visibility.');
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    if (!isCatalogLive) return;
    try {
      await removeProduct(product.id);
      await onRefreshProducts();
      setNotice(`Removed "${product.title}".`);
    } catch {
      setError('Could not delete product.');
    }
  };

  const getDraft = (order: Order) =>
    orderDrafts[order.id] || {
      status: order.status,
      paymentStatus: order.paymentStatus,
      carrier: order.carrier,
      trackingCode: order.trackingCode,
      estimatedDelivery: order.estimatedDelivery,
    };

  const handleSaveOrder = async (order: Order) => {
    const draft = getDraft(order);
    setError('');
    setNotice('');
    try {
      await updateOrderFulfillment({
        orderId: order.id,
        orderNumber: order.orderNumber,
        ...draft,
      });
      setNotice(`Updated fulfillment & public tracking for ${order.orderNumber}.`);
    } catch {
      setError(`Could not update order ${order.orderNumber}.`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-12 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#DFDFDA]">
        <div>
          <h1 className="font-display text-4xl font-semibold text-[#1A1A19]">
            Vendor Dashboard
          </h1>
          <p className="text-sm text-[#5C5C58] mt-1">
            Studio inventory control, restocking, and order fulfillment for {user.email}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isCatalogLive && (
            <>
              <button
                type="button"
                onClick={() => void handleSyncIndiaCatalog()}
                disabled={seeding}
                className="px-4 py-2.5 border border-[#C6C6BF] text-xs font-medium text-[#1A1A19] hover:border-[#1A1A19] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                {seeding ? 'Syncing...' : 'Sync India Catalog'}
              </button>
              <button
                type="button"
                onClick={openNewProduct}
                className="px-4 py-2.5 bg-[#1F3A52] text-white text-xs font-medium hover:bg-[#172C3F] transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus size={14} />
                Add Craft
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void signOut()}
            className="px-4 py-2.5 border border-[#C6C6BF] text-xs font-medium text-[#1A1A19] hover:border-[#1A1A19] transition-colors cursor-pointer whitespace-nowrap"
          >
            Sign out
          </button>
        </div>
      </div>

      {!isCatalogLive && (
        <div className="border border-[#1F3A52]/30 bg-[#E9EFF4] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-sm text-[#1A1A19]">
            <p className="font-semibold">Initialize Live Firestore Catalog</p>
            <p className="text-xs text-[#3F3F3B] mt-1">
              Publish the 6 photographed studio crafts and starter collector reviews to your database once so you can edit inventory, restock items, and accept live customer reviews.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleSeed()}
            disabled={seeding}
            className="px-5 py-2.5 bg-[#1F3A52] text-white text-xs font-medium hover:bg-[#172C3F] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {seeding ? 'Publishing...' : 'Initialize Studio Catalog'}
          </button>
        </div>
      )}

      {notice && (
        <div className="border border-[#1F3A52]/25 bg-[#E9EFF4] px-4 py-3 text-xs text-[#1A1A19]">
          {notice}
        </div>
      )}
      {error && (
        <div className="border border-[#E5C5C5] bg-[#FAF0F0] px-4 py-3 text-xs text-[#8A2C2C]">
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#DFDFDA] bg-white divide-y lg:divide-y-0 lg:divide-x divide-[#DFDFDA]">
        <div className="p-6">
          <p className="text-xs text-[#787872] mb-1">Gross Revenue</p>
          <p className="font-mono text-2xl font-medium text-[#1A1A19] tabular-nums">
            {formatMoney(metrics.activeRevenue)}
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs text-[#787872] mb-1">Open Orders</p>
          <p className="font-mono text-2xl font-medium text-[#1A1A19] tabular-nums">
            {metrics.activeOrders}
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs text-[#787872] mb-1">Units on Hand</p>
          <p className="font-mono text-2xl font-medium text-[#1A1A19] tabular-nums">
            {metrics.totalUnits}
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs text-[#787872] mb-1">Low Stock Alerts</p>
          <p className={`font-mono text-2xl font-medium tabular-nums ${metrics.lowStockCount > 0 ? 'text-[#8A2C2C]' : 'text-[#1A1A19]'}`}>
            {metrics.lowStockCount}
          </p>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#EFEFEB] border border-[#DFDFDA]">
        <button
          type="button"
          onClick={() => setTab('inventory')}
          className={`px-4 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'inventory' ? 'bg-white text-[#1A1A19]' : 'text-[#5C5C58] hover:text-[#1A1A19]'
          }`}
        >
          Inventory ({products.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`px-4 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'orders' ? 'bg-white text-[#1A1A19]' : 'text-[#5C5C58] hover:text-[#1A1A19]'
          }`}
        >
          Orders ({orders.length})
        </button>
      </div>

      {/* Inventory Table */}
      {tab === 'inventory' && (
        <div className="border border-[#DFDFDA] bg-white overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[780px]">
            <thead>
              <tr className="border-b border-[#DFDFDA] text-xs text-[#787872] bg-[#F8F8F6]">
                <th className="py-3 px-4 font-medium">Craft</th>
                <th className="py-3 px-4 font-medium">SKU</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium text-right">Price</th>
                <th className="py-3 px-4 font-medium text-center">Stock</th>
                <th className="py-3 px-4 font-medium">Visibility</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DFDFDA]">
              {products.map((product) => {
                const isLow = product.stock <= product.lowStockThreshold;
                return (
                  <tr key={product.id} className="hover:bg-[#F8F8F6]/60">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-10 bg-[#EFEFEB] shrink-0 overflow-hidden">
                          <ProductVisual
                            title={product.title}
                            imageUrl={product.imageUrl}
                            visualKey={product.visualKey}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-[#1A1A19] truncate">{product.title}</p>
                          <p className="text-xs text-[#787872]">{product.makerName}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#5C5C58]">{product.sku}</td>
                    <td className="py-3 px-4 text-xs text-[#5C5C58]">{product.category}</td>
                    <td className="py-3 px-4 font-mono text-xs text-right tabular-nums text-[#1A1A19]">
                      {formatMoney(product.priceCents)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleQuickStock(product, -1)}
                          disabled={!isCatalogLive || product.stock <= 0}
                          className="w-6 h-6 border border-[#C6C6BF] text-xs hover:border-[#1A1A19] disabled:opacity-40 cursor-pointer"
                          aria-label="Decrease stock by 1"
                        >
                          −
                        </button>
                        <span
                          className={`w-10 text-center font-mono text-xs tabular-nums ${
                            isLow ? 'text-[#8A2C2C] font-medium' : 'text-[#1A1A19]'
                          }`}
                        >
                          {product.stock}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleQuickStock(product, 1)}
                          disabled={!isCatalogLive}
                          className="w-6 h-6 border border-[#C6C6BF] text-xs hover:border-[#1A1A19] disabled:opacity-40 cursor-pointer"
                          aria-label="Increase stock by 1"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleQuickStock(product, 5)}
                          disabled={!isCatalogLive}
                          className="px-1.5 h-6 border border-[#C6C6BF] text-[11px] font-mono text-[#5C5C58] hover:border-[#1A1A19] disabled:opacity-40 cursor-pointer"
                          aria-label="Restock by 5"
                        >
                          +5
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => void handleToggleStatus(product)}
                        disabled={!isCatalogLive}
                        className="text-xs underline underline-offset-4 text-[#1F3A52] disabled:opacity-40 cursor-pointer capitalize"
                      >
                        {product.status}
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditProduct(product)}
                          disabled={!isCatalogLive}
                          className="p-1.5 text-[#5C5C58] hover:text-[#1A1A19] disabled:opacity-40 cursor-pointer"
                          aria-label={`Edit ${product.title}`}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteProduct(product)}
                          disabled={!isCatalogLive}
                          className="p-1.5 text-[#5C5C58] hover:text-[#8A2C2C] disabled:opacity-40 cursor-pointer"
                          aria-label={`Delete ${product.title}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Orders Management */}
      {tab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="border border-[#DFDFDA] bg-white p-8 text-sm text-[#5C5C58]">
              No customer orders received yet. Orders placed through checkout will appear here live.
            </div>
          ) : (
            orders.map((order) => {
              const draft = getDraft(order);
              return (
                <div key={order.id} className="border border-[#DFDFDA] bg-white p-6 space-y-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 border-b border-[#DFDFDA]">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C5C58]">
                        <span className="font-mono font-medium text-[#1A1A19]">
                          {order.orderNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTimestamp(order.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono uppercase">{order.paymentMethod}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{order.paymentReference}</span>
                      </div>
                      <p className="text-sm font-medium text-[#1A1A19]">
                        {order.customerName} — {order.customerEmail} · {order.phone}
                      </p>
                      <p className="text-xs text-[#787872]">
                        {order.shippingAddress}, {order.postalCode}
                      </p>
                    </div>
                    <span className="font-mono text-base font-medium tabular-nums text-[#1A1A19]">
                      {formatMoney(order.totalCents)}
                    </span>
                  </div>

                  <p className="text-xs text-[#3F3F3B]">
                    Items: {order.items.map((item) => `${item.quantity}× ${item.title}`).join(', ')}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
                    <div>
                      <label className="block text-xs text-[#787872] mb-1">Fulfillment</label>
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setOrderDrafts((prev) => ({
                            ...prev,
                            [order.id]: { ...draft, status: e.target.value as OrderStatus },
                          }))
                        }
                        className="w-full h-9 px-2.5 text-xs border border-[#C6C6BF] bg-[#F8F8F6]"
                      >
                        <option value="confirmed">Confirmed</option>
                        <option value="crafting">In Studio</option>
                        <option value="packed">Packed</option>
                        <option value="shipped">In Transit</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs text-[#787872] mb-1">Payment</label>
                      <select
                        value={draft.paymentStatus}
                        onChange={(e) =>
                          setOrderDrafts((prev) => ({
                            ...prev,
                            [order.id]: { ...draft, paymentStatus: e.target.value as PaymentStatus },
                          }))
                        }
                        className="w-full h-9 px-2.5 text-xs border border-[#C6C6BF] bg-[#F8F8F6]"
                      >
                        <option value="authorized">Authorized</option>
                        <option value="pending_cod">Pending COD</option>
                        <option value="paid">Paid</option>
                        <option value="refunded">Refunded</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs text-[#787872] mb-1">Carrier</label>
                      <input
                        type="text"
                        value={draft.carrier}
                        onChange={(e) =>
                          setOrderDrafts((prev) => ({
                            ...prev,
                            [order.id]: { ...draft, carrier: e.target.value },
                          }))
                        }
                        placeholder="Blue Dart / Delhivery"
                        className="w-full h-9 px-2.5 text-xs border border-[#C6C6BF]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-[#787872] mb-1">Tracking Code</label>
                      <input
                        type="text"
                        value={draft.trackingCode}
                        onChange={(e) =>
                          setOrderDrafts((prev) => ({
                            ...prev,
                            [order.id]: { ...draft, trackingCode: e.target.value },
                          }))
                        }
                        placeholder="1Z999..."
                        className="w-full h-9 px-2.5 text-xs border border-[#C6C6BF] font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-[#787872] mb-1">Est. Delivery</label>
                      <input
                        type="text"
                        value={draft.estimatedDelivery}
                        onChange={(e) =>
                          setOrderDrafts((prev) => ({
                            ...prev,
                            [order.id]: { ...draft, estimatedDelivery: e.target.value },
                          }))
                        }
                        placeholder="Jan 14, 2027"
                        className="w-full h-9 px-2.5 text-xs border border-[#C6C6BF]"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleSaveOrder(order)}
                      className="h-9 px-4 bg-[#1A1A19] text-white text-xs font-medium hover:bg-[#1F3A52] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Save Update
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Add / Edit Craft Modal */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setShowForm(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-[#F8F8F6] border border-[#DFDFDA] w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 md:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 mb-6 border-b border-[#DFDFDA]">
              <h2 className="font-display text-2xl font-semibold text-[#1A1A19]">
                {editingId ? 'Edit Craft Listing' : 'Add New Craft'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 hover:bg-[#EFEFEB] cursor-pointer"
                aria-label="Close form"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#5C5C58] mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5C5C58] mb-1">SKU (uppercase)</label>
                  <input
                    type="text"
                    required
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                    placeholder="CER-BOWL-07"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF] font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[#5C5C58] mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as CraftCategory })}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF]"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#5C5C58] mb-1">Price (INR ₹)</label>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    required
                    value={priceRupees}
                    onChange={(e) => setPriceRupees(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5C5C58] mb-1">Stock Qty</label>
                  <input
                    type="number"
                    min="0"
                    max="10000"
                    required
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF] font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#5C5C58] mb-1">Maker Studio</label>
                  <input
                    type="text"
                    required
                    value={form.makerName}
                    onChange={(e) => setForm({ ...form, makerName: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5C5C58] mb-1">Origin</label>
                  <input
                    type="text"
                    required
                    value={form.origin}
                    onChange={(e) => setForm({ ...form, origin: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#5C5C58] mb-1">Materials</label>
                  <input
                    type="text"
                    required
                    value={form.materials}
                    onChange={(e) => setForm({ ...form, materials: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5C5C58] mb-1">Dimensions</label>
                  <input
                    type="text"
                    required
                    value={form.dimensions}
                    onChange={(e) => setForm({ ...form, dimensions: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[#5C5C58] mb-1">Lead Time</label>
                  <input
                    type="text"
                    required
                    value={form.leadTime}
                    onChange={(e) => setForm({ ...form, leadTime: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5C5C58] mb-1">Edition Note</label>
                  <input
                    type="text"
                    value={form.editionLabel}
                    onChange={(e) => setForm({ ...form, editionLabel: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5C5C58] mb-1">Fallback Visual</label>
                  <select
                    value={form.visualKey}
                    onChange={(e) => setForm({ ...form, visualKey: e.target.value as VisualKey })}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF]"
                  >
                    <option value="photo">Photo URL</option>
                    <option value="glaze_sampler">Glaze Swatch Card</option>
                    <option value="linen_swatch">Studio Typography Card</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#5C5C58] mb-1">
                  Image URL (optional https URL or leave blank for studio swatch card)
                </label>
                <input
                  type="text"
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF]"
                />
              </div>

              <div>
                <label className="block text-xs text-[#5C5C58] mb-1">Description</label>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-[#DFDFDA]">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-5 py-2.5 border border-[#C6C6BF] text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="px-6 py-2.5 bg-[#1F3A52] text-white text-xs font-medium hover:bg-[#172C3F] disabled:opacity-50 cursor-pointer"
                >
                  {savingProduct ? 'Saving...' : editingId ? 'Save Changes' : 'Create Craft'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
