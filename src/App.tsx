import { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu, Search, X } from 'lucide-react';
import { useAuth } from './components/AuthContext';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { OrderTrackingView } from './components/OrderTrackingView';
import { ProductDetailModal } from './components/ProductDetailModal';
import { ProductVisual } from './components/ProductVisual';
import { VendorDashboard } from './components/VendorDashboard';
import { HERO_IMAGE_URL, STUDIO_CATALOG } from './lib/catalog';
import { checkCatalogSeeded, fetchProducts } from './lib/storeService';
import {
  CATEGORIES,
  type CartItem,
  type CraftCategory,
  formatMoney,
  type Order,
  type Product,
} from './types/store';

type PageRoute = 'home' | 'track' | 'vendor';

const CART_STORAGE_KEY = 'kiln_loom_bag_v1';

function buildPreviewCatalog(): Product[] {
  const now = new Date();
  return STUDIO_CATALOG.map((item) => ({
    ...item,
    ownerId: 'studio-preview',
    createdAt: now,
    updatedAt: now,
  }));
}

export default function App() {
  const { user, isAdmin, authReady, signInWithGoogle, signOut } = useAuth();
  const [route, setRoute] = useState<PageRoute>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [products, setProducts] = useState<Product[]>(() => buildPreviewCatalog());
  const [isCatalogLive, setIsCatalogLive] = useState(false);
  const [loadingProducts, setLoadingProducts] = useState(true);

  const [activeCategory, setActiveCategory] = useState<CraftCategory | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const [trackedOrderNumber, setTrackedOrderNumber] = useState('');
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);

  // Restore saved shopping bag from localStorage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CartItem[];
        if (Array.isArray(parsed)) {
          setCart(parsed.filter((entry) => entry?.product?.id && entry.quantity > 0));
        }
      }
    } catch {
      // Ignore malformed cache
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota issues
    }
  }, [cart]);

  const loadCatalog = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const seeded = await checkCatalogSeeded();
      if (!seeded) {
        setIsCatalogLive(false);
        setProducts(buildPreviewCatalog());
        return;
      }
      const includeDrafts = isAdmin;
      const list = await fetchProducts(includeDrafts);
      if (list.length > 0 || includeDrafts) {
        setProducts(list);
        setIsCatalogLive(true);
      } else {
        setProducts(buildPreviewCatalog());
        setIsCatalogLive(false);
      }
    } catch {
      setProducts(buildPreviewCatalog());
      setIsCatalogLive(false);
    } finally {
      setLoadingProducts(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!authReady) return;
    void loadCatalog();
  }, [authReady, loadCatalog]);

  const showToast = (message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === message ? '' : prev));
    }, 2800);
  };

  const handleAddToCart = (product: Product, quantity = 1) => {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? {
                ...item,
                quantity: Math.min(product.stock, item.quantity + quantity),
              }
            : item,
        );
      }
      return [...prev, { product, quantity: Math.min(product.stock, quantity) }];
    });
    showToast(`Added ${product.title} to bag`);
  };

  const handleUpdateCartQty = (productId: string, quantity: number) => {
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId ? { ...item, quantity: Math.max(1, quantity) } : item,
      ),
    );
  };

  const handleRemoveCartItem = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const handleClearCart = () => setCart([]);

  const handleOrderComplete = (order: Order) => {
    setRecentOrders((prev) => [order, ...prev]);
    if (isCatalogLive) {
      void loadCatalog();
    } else {
      // Optimistically reflect stock reduction in preview mode
      setProducts((prev) =>
        prev.map((product) => {
          const ordered = order.items.find((item) => item.productId === product.id);
          if (!ordered) return product;
          return { ...product, stock: Math.max(0, product.stock - ordered.quantity) };
        }),
      );
    }
  };

  const handleTrackOrder = (orderNumber: string) => {
    setTrackedOrderNumber(orderNumber);
    setRoute('track');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const visibleCatalogProducts = useMemo(() => {
    const queryLower = searchQuery.trim().toLowerCase();
    return products
      .filter((product) => product.status === 'active')
      .filter((product) => activeCategory === 'All' || product.category === activeCategory)
      .filter((product) => {
        if (!queryLower) return true;
        return (
          product.title.toLowerCase().includes(queryLower) ||
          product.makerName.toLowerCase().includes(queryLower) ||
          product.category.toLowerCase().includes(queryLower) ||
          product.materials.toLowerCase().includes(queryLower)
        );
      })
      .sort((a, b) => Number(b.featured) - Number(a.featured));
  }, [products, activeCategory, searchQuery]);

  const navigate = (target: PageRoute, scrollId?: string) => {
    setRoute(target);
    setMobileMenuOpen(false);
    if (scrollId) {
      window.setTimeout(() => {
        document.getElementById(scrollId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F8F6] text-[#1A1A19]">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 h-16 bg-[#F8F8F6]/95 backdrop-blur-sm border-b border-[#DFDFDA]">
        <div className="max-w-7xl mx-auto h-full px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="font-display text-2xl font-semibold tracking-tight text-[#1A1A19] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Kiln &amp; Loom
          </button>

          {/* Zone 2: 4 concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C5C58]">
            <button
              type="button"
              onClick={() => navigate('home', 'collection')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                route === 'home'
                  ? 'text-[#1A1A19] underline underline-offset-8 decoration-[#1F3A52]'
                  : 'hover:text-[#1A1A19] hover:underline underline-offset-8'
              }`}
            >
              Collection
            </button>
            <button
              type="button"
              onClick={() => navigate('home', 'craft-story')}
              className="whitespace-nowrap shrink-0 hover:text-[#1A1A19] hover:underline underline-offset-8 transition-colors cursor-pointer"
            >
              Craftsmanship
            </button>
            <button
              type="button"
              onClick={() => navigate('track')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                route === 'track'
                  ? 'text-[#1A1A19] underline underline-offset-8 decoration-[#1F3A52]'
                  : 'hover:text-[#1A1A19] hover:underline underline-offset-8'
              }`}
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => navigate('vendor')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                route === 'vendor'
                  ? 'text-[#1A1A19] underline underline-offset-8 decoration-[#1F3A52]'
                  : 'hover:text-[#1A1A19] hover:underline underline-offset-8'
              }`}
            >
              Vendor
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="px-4 py-2 text-xs font-medium bg-[#1F3A52] text-white hover:bg-[#172C3F] transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              {cartCount > 0 ? `Bag (${cartCount})` : 'Bag'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="md:hidden p-2 text-[#1A1A19] cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-b border-[#DFDFDA] bg-white px-6 py-4 flex flex-col gap-3 text-sm font-medium text-[#1A1A19]">
            <button
              type="button"
              onClick={() => navigate('home', 'collection')}
              className="text-left py-1 cursor-pointer"
            >
              Collection
            </button>
            <button
              type="button"
              onClick={() => navigate('home', 'craft-story')}
              className="text-left py-1 cursor-pointer"
            >
              Craftsmanship
            </button>
            <button
              type="button"
              onClick={() => navigate('track')}
              className="text-left py-1 cursor-pointer"
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => navigate('vendor')}
              className="text-left py-1 cursor-pointer"
            >
              Vendor Dashboard
            </button>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {route === 'home' && (
          <>
            {/* Section 1: Split-Screen Editorial Hero */}
            <section className="border-b border-[#DFDFDA] bg-[#F8F8F6]">
              <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch">
                <div className="lg:col-span-5 px-6 lg:pr-12 py-14 lg:py-24 flex flex-col justify-center">
                  <p className="text-xs text-[#5C5C58] mb-5 tracking-wide">
                    Direct from Indian karigars · Insured pan-India delivery
                  </p>
                  <h1 className="font-display text-5xl sm:text-6xl font-semibold text-[#1A1A19] leading-[1.06] tracking-tight text-balance mb-6">
                    Indian craft shaped by hand, built to last generations.
                  </h1>
                  <p className="text-base text-[#5C5C58] leading-relaxed max-w-md mb-8">
                    Jaipur stoneware, Kashmiri walnut woodwork, Bhuj handloom textiles, and Moradabad brassware — shipped directly from artisan clusters with GST receipts and Cash on Delivery.
                  </p>
                  <div className="flex flex-wrap items-center gap-6">
                    <button
                      type="button"
                      onClick={() =>
                        document.getElementById('collection')?.scrollIntoView({ behavior: 'smooth' })
                      }
                      className="px-7 py-3 bg-[#1F3A52] text-white text-sm font-medium hover:bg-[#172C3F] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Explore Collection
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('track')}
                      className="text-sm font-medium text-[#1A1A19] underline underline-offset-4 decoration-[#C6C6BF] hover:decoration-[#1A1A19] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Track an order
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-7 bg-[#EFEFEB] min-h-[320px] lg:min-h-[540px] relative overflow-hidden">
                  <img
                    src={HERO_IMAGE_URL}
                    alt="Kiln & Loom studio workbench displaying an indigo stoneware vessel, carved walnut tray, and woven linen runner"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </section>

            {/* Section 2: Featured Collection Grid */}
            <section id="collection" className="max-w-7xl mx-auto px-6 py-16 lg:py-20 space-y-10">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#DFDFDA]">
                <div>
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1A1A19]">
                    Featured Collection
                  </h2>
                  <p className="text-sm text-[#5C5C58] mt-1">
                    Select any piece for dimensions, materials, and collector reviews.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  {/* Interactive Category Filter Controls */}
                  <div className="flex items-center gap-1 p-1 bg-[#EFEFEB] border border-[#DFDFDA] overflow-x-auto">
                    {(['All', ...CATEGORIES] as const).map((category) => (
                      <button
                        key={category}
                        type="button"
                        onClick={() => setActiveCategory(category)}
                        className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          activeCategory === category
                            ? 'bg-white text-[#1A1A19]'
                            : 'text-[#5C5C58] hover:text-[#1A1A19]'
                        }`}
                      >
                        {category}
                      </button>
                    ))}
                  </div>

                  {/* Search Input */}
                  <div className="relative sm:w-52">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[#787872]"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search crafts..."
                      aria-label="Search crafts"
                      className="w-full h-9 pl-8 pr-3 bg-white border border-[#DFDFDA] text-xs text-[#1A1A19]"
                    />
                  </div>
                </div>
              </div>

              {loadingProducts ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="space-y-4">
                      <div className="aspect-[4/3] bg-[#EFEFEB]" />
                      <div className="h-4 w-1/3 bg-[#EFEFEB]" />
                      <div className="h-5 w-2/3 bg-[#EFEFEB]" />
                    </div>
                  ))}
                </div>
              ) : visibleCatalogProducts.length === 0 ? (
                <div className="border border-[#DFDFDA] bg-white p-12 text-center">
                  <p className="font-display text-2xl text-[#1A1A19] mb-2">No matching pieces</p>
                  <p className="text-sm text-[#5C5C58] mb-5">
                    Try clearing your search or selecting another craft discipline.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCategory('All');
                      setSearchQuery('');
                    }}
                    className="px-5 py-2 border border-[#1A1A19] text-xs font-medium cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
                  {visibleCatalogProducts.map((product) => {
                    const outOfStock = product.stock <= 0;
                    return (
                      <article
                        key={product.id}
                        className="group flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedProduct(product)}
                          className="block w-full aspect-[4/3] bg-[#EFEFEB] overflow-hidden text-left cursor-pointer mb-4"
                          aria-label={`View details for ${product.title}`}
                        >
                          <ProductVisual
                            title={product.title}
                            imageUrl={product.imageUrl}
                            visualKey={product.visualKey}
                            className="transition-transform duration-500 group-hover:scale-[1.03]"
                          />
                        </button>

                        <div className="flex items-center justify-between gap-2 text-xs text-[#787872] mb-1.5">
                          <span className="truncate">
                            {product.category} · {product.makerName}
                          </span>
                          {product.editionLabel && (
                            <span className="shrink-0 text-[#5C5C58]">{product.editionLabel}</span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => setSelectedProduct(product)}
                          className="text-left text-base font-semibold text-[#1A1A19] hover:text-[#1F3A52] transition-colors cursor-pointer mb-3"
                        >
                          {product.title}
                        </button>

                        <div className="mt-auto pt-3 border-t border-[#DFDFDA] flex items-center justify-between gap-4">
                          <span className="font-mono text-sm font-medium text-[#1A1A19] tabular-nums">
                            {formatMoney(product.priceCents)}
                          </span>
                          <button
                            type="button"
                            disabled={outOfStock}
                            onClick={() => handleAddToCart(product, 1)}
                            className="text-xs font-medium text-[#1F3A52] underline underline-offset-4 decoration-[#1F3A52]/40 hover:decoration-[#1F3A52] disabled:text-[#787872] disabled:no-underline cursor-pointer whitespace-nowrap"
                          >
                            {outOfStock ? 'Sold Out' : 'Add to Bag'}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Section 3: Craftsmanship & Collector Proof */}
            <section id="craft-story" className="border-t border-b border-[#DFDFDA] bg-white">
              <div className="max-w-7xl mx-auto px-6 py-16 lg:py-20 space-y-14">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-10 lg:gap-14">
                  <div className="space-y-3">
                    <p className="font-mono text-xs text-[#787872]">01. Karigar Origin</p>
                    <h3 className="font-display text-2xl font-semibold text-[#1A1A19]">
                      Traceable craft cluster provenance
                    </h3>
                    <p className="text-sm text-[#5C5C58] leading-relaxed">
                      Every vessel, tray, and textile carries the maker guild from Jaipur, Srinagar, Bhuj, Khurja, or Moradabad along with honest material notes.
                    </p>
                  </div>
                  <div className="space-y-3">
                    <p className="font-mono text-xs text-[#787872]">02. UPI, Cards &amp; COD</p>
                    <h3 className="font-display text-2xl font-semibold text-[#1A1A19]">
                      Protected INR checkout with GST
                    </h3>
                    <p className="text-sm text-[#5C5C58] leading-relaxed">
                      Server-verified totals include 12% GST and free pan-India shipping above ₹2,500, with full Cash on Delivery support at your doorstep.
                    </p>
                  </div>
                  <div className="space-y-3">
                    <p className="font-mono text-xs text-[#787872]">03. Pan-India Tracking</p>
                    <h3 className="font-display text-2xl font-semibold text-[#1A1A19]">
                      Insured Blue Dart &amp; Delhivery transit
                    </h3>
                    <p className="text-sm text-[#5C5C58] leading-relaxed">
                      Follow every milestone from kiln inspection and double-boxed crating to final PIN-code delivery using your order number.
                    </p>
                  </div>
                </div>

                {/* Attributable Testimonials */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-10 pt-12 border-t border-[#DFDFDA]">
                  <blockquote className="space-y-3">
                    <p className="font-display text-2xl text-[#1A1A19] leading-snug">
                      “Before Kiln &amp; Loom, sourcing consistent handmade stoneware across Indian clusters took months of phone calls. The glaze study box and GST billing made our Bengaluru restaurant launch effortless.”
                    </p>
                    <footer className="text-xs text-[#5C5C58]">
                      Kavita Subramanian · Principal Architect, Vayu Design Studio, Bengaluru
                    </footer>
                  </blockquote>
                  <blockquote className="space-y-3">
                    <p className="font-display text-2xl text-[#1A1A19] leading-snug">
                      “Our Moradabad brass stand and Kashmiri walnut tray arrived in Mumbai completely protected. Genuine collector reviews and clear dispatch dates made ordering online feel personal.”
                    </p>
                    <footer className="text-xs text-[#5C5C58]">
                      Siddharth Joshi · Hospitality Buyer, Malabar Table, Mumbai
                    </footer>
                  </blockquote>
                </div>
              </div>
            </section>
          </>
        )}

        {route === 'track' && (
          <OrderTrackingView
            initialOrderNumber={trackedOrderNumber}
            recentOrders={recentOrders}
          />
        )}

        {route === 'vendor' && (
          <VendorDashboard
            products={products}
            isCatalogLive={isCatalogLive}
            onRefreshProducts={loadCatalog}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="bg-[#F8F8F6] border-t border-[#DFDFDA]">
        <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-xs text-[#5C5C58]">
          <div className="space-y-1">
            <p className="font-display text-lg font-semibold text-[#1A1A19]">Kiln &amp; Loom</p>
            <p>© {new Date().getFullYear()} Kiln &amp; Loom India Craft Collective. Bengaluru, Karnataka.</p>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => navigate('home', 'collection')}
              className="hover:text-[#1A1A19] cursor-pointer"
            >
              Collection
            </button>
            <button
              type="button"
              onClick={() => navigate('track')}
              className="hover:text-[#1A1A19] cursor-pointer"
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => navigate('vendor')}
              className="hover:text-[#1A1A19] cursor-pointer"
            >
              Vendor Console
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => void signOut()}
                className="text-[#1A1A19] underline underline-offset-4 cursor-pointer"
              >
                Sign out ({user.displayName?.split(' ')[0] || 'Account'})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="text-[#1A1A19] underline underline-offset-4 cursor-pointer"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Product Detail & Review Modal */}
      <ProductDetailModal
        product={selectedProduct}
        isCatalogLive={isCatalogLive}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
      />

      {/* Shopping Bag & Checkout Drawer */}
      <CartCheckoutDrawer
        open={cartOpen}
        items={cart}
        isCatalogLive={isCatalogLive}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onRemove={handleRemoveCartItem}
        onClearCart={handleClearCart}
        onOrderComplete={handleOrderComplete}
        onTrackOrder={handleTrackOrder}
      />

      {/* Minimal Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#1A1A19] text-white px-5 py-2.5 text-xs font-medium flex items-center gap-4">
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="underline underline-offset-4 text-[#C9D8E5] cursor-pointer whitespace-nowrap"
          >
            View Bag
          </button>
        </div>
      )}
    </div>
  );
}
