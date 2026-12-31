import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Lock, Minus, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { useAuth } from './AuthContext';
import { ProductVisual } from './ProductVisual';
import {
  fetchUserProfile,
  placeOrderAtomically,
  saveUserProfile,
} from '../lib/storeService';
import {
  computeOrderTotals,
  formatMoney,
  FREE_SHIPPING_THRESHOLD_CENTS,
  generateOrderNumber,
  type CartItem,
  type Order,
  type PaymentConfig,
  type PaymentMethod,
  type PaymentStatus,
} from '../types/store';

interface CartCheckoutDrawerProps {
  open: boolean;
  items: CartItem[];
  isCatalogLive: boolean;
  onClose: () => void;
  onUpdateQty: (productId: string, quantity: number) => void;
  onRemove: (productId: string) => void;
  onClearCart: () => void;
  onOrderComplete: (order: Order) => void;
  onTrackOrder: (orderNumber: string) => void;
}

type DrawerStep = 'bag' | 'checkout' | 'confirmation';

export function CartCheckoutDrawer({
  open,
  items,
  isCatalogLive,
  onClose,
  onUpdateQty,
  onRemove,
  onClearCart,
  onOrderComplete,
  onTrackOrder,
}: CartCheckoutDrawerProps) {
  const { user, signInWithGoogle } = useAuth();
  const [step, setStep] = useState<DrawerStep>('bag');
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('sandbox');

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [notes, setNotes] = useState('');
  const [hasExistingProfile, setHasExistingProfile] = useState(false);

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (!open) return;
    if (step === 'confirmation' && items.length > 0) {
      setStep('bag');
    }
    void fetch('/api/payments/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaymentConfig | null) => {
        if (data) {
          setPaymentConfig(data);
          setPaymentMethod(data.stripeConfigured ? 'stripe' : 'sandbox');
        }
      })
      .catch(() => {
        // Fallback silently to sandbox mode explanation.
      });
  }, [open, items.length, step]);

  useEffect(() => {
    if (!user || !open) return;
    setCustomerName((prev) => prev || user.displayName || '');
    setCustomerEmail((prev) => prev || user.email || '');
    void fetchUserProfile(user.uid)
      .then((profile) => {
        if (profile) {
          setHasExistingProfile(true);
          setCustomerName((prev) => prev || profile.displayName);
          setPhone((prev) => prev || profile.defaultPhone);
          setShippingAddress((prev) => prev || profile.defaultAddress);
          setPostalCode((prev) => prev || profile.defaultPostalCode);
        }
      })
      .catch(() => {
        // Ignore profile preload failures.
      });
  }, [user, open]);

  if (!open) return null;

  const subtotalCents = items.reduce(
    (sum, entry) => sum + entry.product.priceCents * entry.quantity,
    0,
  );
  const totals = computeOrderTotals(subtotalCents);
  const remainingForFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD_CENTS - subtotalCents);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!user) {
      setError('Please sign in with Google to complete checkout and receive order tracking.');
      return;
    }
    if (items.length === 0) {
      setError('Your bag is empty.');
      return;
    }
    if (
      customerName.trim().length < 2 ||
      phone.trim().length < 7 ||
      shippingAddress.trim().length < 8 ||
      postalCode.trim().length < 3
    ) {
      setError('Please complete all recipient and delivery address fields.');
      return;
    }

    setProcessing(true);
    try {
      const orderNumber = generateOrderNumber();
      const checkoutItems = items.map((entry) => ({
        productId: entry.product.id,
        sku: entry.product.sku,
        title: entry.product.title,
        quantity: entry.quantity,
        priceCents: entry.product.priceCents,
      }));

      let endpoint = '/api/payments/sandbox-authorize';
      if (paymentMethod === 'stripe' && paymentConfig?.stripeConfigured) {
        endpoint = '/api/payments/create-intent';
      } else if (paymentMethod === 'cod') {
        endpoint = '/api/payments/prepare-cod';
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber,
          customerEmail: customerEmail.trim() || user.email || '',
          items: checkoutItems,
        }),
      });

      const payload = (await response.json()) as {
        error?: string;
        paymentReference?: string;
        paymentStatus?: PaymentStatus;
        mode?: PaymentMethod;
      };

      if (!response.ok || !payload.paymentReference) {
        throw new Error(payload.error || 'Unable to authorize payment on the server.');
      }

      const savedOrder = await placeOrderAtomically({
        orderNumber,
        customerId: user.uid,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim() || user.email || '',
        phone: phone.trim(),
        shippingAddress: shippingAddress.trim(),
        postalCode: postalCode.trim(),
        items: items.map((entry) => ({
          productId: entry.product.id,
          sku: entry.product.sku,
          title: entry.product.title,
          category: entry.product.category,
          priceCents: entry.product.priceCents,
          quantity: entry.quantity,
          imageUrl: entry.product.imageUrl,
          visualKey: entry.product.visualKey,
        })),
        paymentMethod: payload.mode || paymentMethod,
        paymentStatus: payload.paymentStatus || (paymentMethod === 'cod' ? 'pending_cod' : 'authorized'),
        paymentReference: payload.paymentReference,
        notes: notes.trim(),
        decrementFirestoreStock: isCatalogLive,
      });

      // Save shipping defaults privately for faster repeat orders
      void saveUserProfile({
        uid: user.uid,
        displayName: customerName.trim(),
        email: customerEmail.trim() || user.email || '',
        defaultPhone: phone.trim(),
        defaultAddress: shippingAddress.trim(),
        defaultPostalCode: postalCode.trim(),
        isNew: !hasExistingProfile,
      }).catch(() => {});

      setConfirmedOrder(savedOrder);
      onOrderComplete(savedOrder);
      onClearCart();
      setStep('confirmation');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not complete your order. Please try again.',
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag and checkout"
    >
      <div
        className="w-full max-w-lg h-full bg-[#F8F8F6] border-l border-[#DFDFDA] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#DFDFDA] bg-white">
          <div className="flex items-center gap-3">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => setStep('bag')}
                className="p-1 text-[#5C5C58] hover:text-[#1A1A19] cursor-pointer"
                aria-label="Back to bag"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <h2 className="font-display text-2xl font-semibold text-[#1A1A19]">
              {step === 'bag' && `Shopping Bag (${items.reduce((s, i) => s + i.quantity, 0)})`}
              {step === 'checkout' && 'Secure Checkout'}
              {step === 'confirmation' && 'Order Confirmed'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#1A1A19] hover:bg-[#EFEFEB] transition-colors cursor-pointer"
            aria-label="Close drawer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {step === 'bag' && (
            <>
              {items.length === 0 ? (
                <div className="py-16 text-center">
                  <p className="font-display text-2xl text-[#1A1A19] mb-2">
                    Your bag is empty
                  </p>
                  <p className="text-sm text-[#5C5C58] mb-6">
                    Explore small-batch ceramics, woodwork, textiles, and forged metalwork.
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-6 py-2.5 bg-[#1F3A52] text-white text-sm font-medium hover:bg-[#172C3F] transition-colors cursor-pointer"
                  >
                    Browse Collection
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="pb-4 border-b border-[#DFDFDA]">
                    <p className="text-xs text-[#5C5C58] mb-2 tabular-nums">
                      {remainingForFreeShipping === 0
                        ? 'Your order qualifies for free insured pan-India shipping.'
                        : `Add ${formatMoney(remainingForFreeShipping)} more for free insured pan-India shipping.`}
                    </p>
                    <div className="h-1 bg-[#E3E3DE] w-full">
                      <div
                        className="h-full bg-[#1F3A52] transition-all duration-300"
                        style={{
                          width: `${Math.min(100, Math.round((subtotalCents / FREE_SHIPPING_THRESHOLD_CENTS) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="divide-y divide-[#DFDFDA]">
                    {items.map((entry) => (
                      <div key={entry.product.id} className="py-4 flex gap-4">
                        <div className="w-20 h-20 bg-[#EFEFEB] shrink-0 overflow-hidden">
                          <ProductVisual
                            title={entry.product.title}
                            imageUrl={entry.product.imageUrl}
                            visualKey={entry.product.visualKey}
                          />
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col justify-between">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs text-[#787872]">{entry.product.category}</p>
                              <h3 className="text-sm font-semibold text-[#1A1A19] truncate">
                                {entry.product.title}
                              </h3>
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemove(entry.product.id)}
                              className="p-1 text-[#787872] hover:text-[#8A2C2C] cursor-pointer"
                              aria-label={`Remove ${entry.product.title}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>

                          <div className="flex items-center justify-between mt-3">
                            <div className="flex items-center border border-[#C6C6BF] bg-white">
                              <button
                                type="button"
                                onClick={() =>
                                  entry.quantity > 1
                                    ? onUpdateQty(entry.product.id, entry.quantity - 1)
                                    : onRemove(entry.product.id)
                                }
                                className="w-7 h-7 flex items-center justify-center cursor-pointer"
                                aria-label="Decrease item quantity"
                              >
                                <Minus size={12} />
                              </button>
                              <span className="w-7 text-center font-mono text-xs tabular-nums">
                                {entry.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateQty(
                                    entry.product.id,
                                    Math.min(entry.product.stock || 20, entry.quantity + 1),
                                  )
                                }
                                disabled={entry.quantity >= (entry.product.stock || 20)}
                                className="w-7 h-7 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                                aria-label="Increase item quantity"
                              >
                                <Plus size={12} />
                              </button>
                            </div>
                            <span className="font-mono text-sm font-medium text-[#1A1A19] tabular-nums">
                              {formatMoney(entry.product.priceCents * entry.quantity)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {step === 'checkout' && (
            <form id="checkout-form" onSubmit={handlePlaceOrder} className="space-y-5">
              {!user && (
                <div className="border border-[#DFDFDA] bg-white p-4 space-y-3">
                  <p className="text-sm text-[#1A1A19] font-medium">
                    Sign in to link this order to your account
                  </p>
                  <p className="text-xs text-[#5C5C58] leading-relaxed">
                    Google Sign-In protects your shipping details and enables instant receipt history and order tracking.
                  </p>
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="w-full py-2.5 px-4 bg-[#1A1A19] text-white text-xs font-medium hover:bg-[#1F3A52] transition-colors cursor-pointer"
                  >
                    Sign in with Google
                  </button>
                </div>
              )}

              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-[#5C5C58]">Delivery Details</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="co-name" className="block text-xs text-[#5C5C58] mb-1">
                      Full Name
                    </label>
                    <input
                      id="co-name"
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      maxLength={100}
                      required
                      className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF]"
                    />
                  </div>
                  <div>
                    <label htmlFor="co-phone" className="block text-xs text-[#5C5C58] mb-1">
                      Mobile Number (+91)
                    </label>
                    <input
                      id="co-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      maxLength={30}
                      required
                      placeholder="+91 98201 45678"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="co-email" className="block text-xs text-[#5C5C58] mb-1">
                    Email Address
                  </label>
                  <input
                    id="co-email"
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    maxLength={120}
                    required
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF]"
                  />
                </div>

                <div>
                  <label htmlFor="co-address" className="block text-xs text-[#5C5C58] mb-1">
                    Delivery Address (House / Landmark / City / State)
                  </label>
                  <input
                    id="co-address"
                    type="text"
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    maxLength={300}
                    required
                    placeholder="Flat 402, 100ft Rd, Indiranagar, Bengaluru, Karnataka"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="co-postal" className="block text-xs text-[#5C5C58] mb-1">
                      PIN Code
                    </label>
                    <input
                      id="co-postal"
                      type="text"
                      inputMode="numeric"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value.replace(/[^0-9A-Za-z -]/g, ''))}
                      maxLength={10}
                      required
                      placeholder="560038"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF] font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="co-notes" className="block text-xs text-[#5C5C58] mb-1">
                      Delivery Note (optional)
                    </label>
                    <input
                      id="co-notes"
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      maxLength={400}
                      placeholder="Gate instructions or gift message"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF]"
                    />
                  </div>
                </div>
              </div>

              {/* Payment Method */}
              <div className="space-y-3 pt-4 border-t border-[#DFDFDA]">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#5C5C58]">Payment Method</h3>
                  <span className="flex items-center gap-1 text-xs text-[#5C5C58]">
                    <Lock size={12} />
                    Server-verified totals
                  </span>
                </div>

                <div className="space-y-2">
                  <label className="flex items-start gap-3 p-3.5 border border-[#C6C6BF] bg-white cursor-pointer">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === (paymentConfig?.stripeConfigured ? 'stripe' : 'sandbox')}
                      onChange={() =>
                        setPaymentMethod(paymentConfig?.stripeConfigured ? 'stripe' : 'sandbox')
                      }
                      className="mt-0.5 accent-[#1F3A52]"
                    />
                    <div className="text-xs leading-relaxed">
                      <p className="font-semibold text-[#1A1A19]">
                        {paymentConfig?.stripeConfigured
                          ? 'UPI / Card Checkout (Stripe INR)'
                          : 'UPI / Card — Verified Sandbox (Preview Mode)'}
                      </p>
                      <p className="text-[#5C5C58] mt-0.5">
                        {paymentConfig?.stripeConfigured
                          ? 'Totals and payment intent are authorized securely in INR on our server.'
                          : 'No UPI PIN or card numbers are collected or stored. Issues a signed server token to test checkout end-to-end.'}
                      </p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-3.5 border border-[#C6C6BF] bg-white cursor-pointer">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'cod'}
                      onChange={() => setPaymentMethod('cod')}
                      className="mt-0.5 accent-[#1F3A52]"
                    />
                    <div className="text-xs leading-relaxed">
                      <p className="font-semibold text-[#1A1A19]">Cash on Delivery (COD)</p>
                      <p className="text-[#5C5C58] mt-0.5">
                        Pay {formatMoney(totals.totalCents)} to the Blue Dart / Delhivery courier on arrival. Free delivery above ₹2,500.
                      </p>
                    </div>
                  </label>
                </div>

                <div className="flex items-start gap-2 text-xs text-[#5C5C58] pt-1">
                  <ShieldCheck size={14} className="shrink-0 mt-0.5 text-[#1F3A52]" />
                  <span>
                    UPI PINs, raw card numbers, and CVVs never touch this application database.
                  </span>
                </div>
              </div>

              {error && (
                <p className="text-xs text-[#8A2C2C] bg-[#FAF0F0] border border-[#E5C5C5] px-3 py-2">
                  {error}
                </p>
              )}
            </form>
          )}

          {step === 'confirmation' && confirmedOrder && (
            <div className="space-y-6 py-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 size={24} className="text-[#1F3A52] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-3xl font-semibold text-[#1A1A19]">
                    Order {confirmedOrder.orderNumber}
                  </h3>
                  <p className="text-sm text-[#5C5C58] mt-1">
                    Confirmed — Preparing studio shipment. A non-PII tracking snapshot is now live.
                  </p>
                </div>
              </div>

              <dl className="border-t border-b border-[#DFDFDA] py-4 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[#787872]">Payment Reference</dt>
                  <dd className="font-mono text-[#1A1A19]">{confirmedOrder.paymentReference}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#787872]">Payment Status</dt>
                  <dd className="text-[#1A1A19]">
                    {confirmedOrder.paymentStatus === 'pending_cod'
                      ? 'Pending Cash on Delivery'
                      : 'Authorized (Server Verified)'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#787872]">Estimated Arrival</dt>
                  <dd className="text-[#1A1A19]">{confirmedOrder.estimatedDelivery}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#787872]">Total</dt>
                  <dd className="font-mono font-medium text-[#1A1A19] tabular-nums">
                    {formatMoney(confirmedOrder.totalCents)}
                  </dd>
                </div>
              </dl>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-[#5C5C58]">Items Ordered</h4>
                {confirmedOrder.items.map((item) => (
                  <div key={item.productId} className="flex justify-between text-sm">
                    <span className="text-[#1A1A19]">
                      {item.quantity}× {item.title}
                    </span>
                    <span className="font-mono tabular-nums text-[#5C5C58]">
                      {formatMoney(item.priceCents * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  onTrackOrder(confirmedOrder.orderNumber);
                  onClose();
                }}
                className="w-full py-3 bg-[#1F3A52] text-white text-sm font-medium hover:bg-[#172C3F] transition-colors cursor-pointer"
              >
                Track Order {confirmedOrder.orderNumber}
              </button>
            </div>
          )}
        </div>

        {/* Footer Totals & Primary CTA */}
        {step !== 'confirmation' && items.length > 0 && (
          <div className="px-6 py-5 border-t border-[#DFDFDA] bg-white space-y-4">
            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between text-[#5C5C58]">
                <dt>Subtotal</dt>
                <dd className="font-mono tabular-nums">{formatMoney(totals.subtotalCents)}</dd>
              </div>
              <div className="flex justify-between text-[#5C5C58]">
                <dt>Insured Shipping</dt>
                <dd className="font-mono tabular-nums">
                  {totals.shippingCents === 0 ? 'Free' : formatMoney(totals.shippingCents)}
                </dd>
              </div>
              <div className="flex justify-between text-[#5C5C58]">
                <dt>GST (12% Handicrafts)</dt>
                <dd className="font-mono tabular-nums">{formatMoney(totals.taxCents)}</dd>
              </div>
              <div className="flex justify-between text-sm font-semibold text-[#1A1A19] pt-2 border-t border-[#DFDFDA]">
                <dt>Total</dt>
                <dd className="font-mono tabular-nums">{formatMoney(totals.totalCents)}</dd>
              </div>
            </dl>

            {step === 'bag' ? (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setStep('checkout');
                }}
                className="w-full py-3 bg-[#1F3A52] text-white text-sm font-medium hover:bg-[#172C3F] transition-colors cursor-pointer"
              >
                Proceed to Checkout
              </button>
            ) : (
              <button
                type="submit"
                form="checkout-form"
                disabled={processing || !user}
                className="w-full py-3 bg-[#1F3A52] text-white text-sm font-medium hover:bg-[#172C3F] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {processing
                  ? 'Authorizing Order...'
                  : paymentMethod === 'cod'
                    ? `Place COD Order · ${formatMoney(totals.totalCents)}`
                    : `Authorize & Place Order · ${formatMoney(totals.totalCents)}`}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
