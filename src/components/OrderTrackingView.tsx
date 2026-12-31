import React, { useEffect, useState } from 'react';
import { PackageCheck, Search } from 'lucide-react';
import { useAuth } from './AuthContext';
import {
  fetchCustomerOrders,
  lookupTrackingByOrderNumber,
} from '../lib/storeService';
import {
  formatMoney,
  formatTimestamp,
  ORDER_STAGES,
  type Order,
  type TrackingSnapshot,
} from '../types/store';

interface OrderTrackingViewProps {
  initialOrderNumber?: string;
  showHistorySection?: boolean;
  recentOrders?: Order[];
}

export function OrderTrackingView({
  initialOrderNumber = '',
  showHistorySection = true,
  recentOrders = [],
}: OrderTrackingViewProps) {
  const { user, signInWithGoogle } = useAuth();
  const [queryOrder, setQueryOrder] = useState(initialOrderNumber);
  const [tracking, setTracking] = useState<TrackingSnapshot | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  const [orders, setOrders] = useState<Order[]>(recentOrders);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const runLookup = async (orderNumber: string) => {
    const normalized = orderNumber.trim().toUpperCase();
    setQueryOrder(normalized);
    setSearchError('');
    setTracking(null);
    if (!normalized) {
      setSearchError('Enter an order number such as KL-2026-AB12CD.');
      return;
    }

    setSearching(true);
    try {
      const result = await lookupTrackingByOrderNumber(normalized);
      if (!result) {
        setSearchError(`No tracking record found for "${normalized}". Double-check the code on your receipt.`);
      } else {
        setTracking(result);
      }
    } catch {
      setSearchError('Unable to check tracking status right now.');
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    if (initialOrderNumber) {
      void runLookup(initialOrderNumber);
    }
  }, [initialOrderNumber]);

  useEffect(() => {
    if (!showHistorySection || !user) {
      setOrders(recentOrders);
      return;
    }
    let cancelled = false;
    setLoadingOrders(true);
    void fetchCustomerOrders(user.uid)
      .then((list) => {
        if (!cancelled) setOrders(list);
      })
      .catch(() => {
        if (!cancelled) setOrders(recentOrders);
      })
      .finally(() => {
        if (!cancelled) setLoadingOrders(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, showHistorySection, recentOrders]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLookup(queryOrder);
  };

  const activeStageIndex = tracking
    ? ORDER_STAGES.findIndex((s) => s.key === tracking.status)
    : -1;

  return (
    <div className="max-w-5xl mx-auto px-6 py-12 md:py-16 space-y-12">
      {/* Public Lookup */}
      <section className="space-y-6">
        <div className="max-w-xl">
          <h1 className="font-display text-4xl md:text-5xl font-semibold text-[#1A1A19] leading-tight text-balance mb-3">
            Track Your Parcel
          </h1>
          <p className="text-sm text-[#5C5C58] leading-relaxed">
            Enter your Kiln &amp; Loom order number to view live studio progress and insured carrier tracking without exposing private address details.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 max-w-xl">
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#787872]"
            />
            <input
              type="text"
              value={queryOrder}
              onChange={(e) => setQueryOrder(e.target.value.toUpperCase())}
              placeholder="KL-2026-AB12CD"
              aria-label="Order number"
              className="w-full h-11 pl-10 pr-4 bg-white border border-[#C6C6BF] font-mono text-sm text-[#1A1A19]"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="h-11 px-6 bg-[#1F3A52] text-white text-sm font-medium hover:bg-[#172C3F] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            {searching ? 'Checking...' : 'Track Order'}
          </button>
        </form>

        {searchError && (
          <p className="text-sm text-[#8A2C2C]">{searchError}</p>
        )}

        {tracking && (
          <div className="border border-[#DFDFDA] bg-white p-6 md:p-8 space-y-8">
            <div className="flex flex-wrap items-baseline justify-between gap-4 pb-5 border-b border-[#DFDFDA]">
              <div>
                <p className="text-xs text-[#787872] font-mono mb-1">Order Reference</p>
                <h2 className="font-display text-3xl font-semibold text-[#1A1A19]">
                  {tracking.orderNumber}
                </h2>
              </div>
              <div className="text-left sm:text-right">
                <p className="text-xs text-[#787872] mb-1">
                  {tracking.status === 'cancelled'
                    ? 'Status'
                    : 'Estimated Arrival'}
                </p>
                <p className="font-mono text-sm font-medium text-[#1A1A19]">
                  {tracking.status === 'cancelled'
                    ? 'Cancelled'
                    : tracking.estimatedDelivery || 'Scheduled'}
                </p>
              </div>
            </div>

            {tracking.status === 'cancelled' ? (
              <div className="py-4 text-sm text-[#8A2C2C]">
                This order has been cancelled. Contact studio support with your order number if you have questions.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
                {ORDER_STAGES.map((stage, idx) => {
                  const completed = idx <= activeStageIndex;
                  const current = idx === activeStageIndex;
                  return (
                    <div key={stage.key} className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2.5 h-2.5 shrink-0 ${
                            completed ? 'bg-[#1F3A52]' : 'bg-[#DFDFDA]'
                          }`}
                        />
                        <div
                          className={`h-px flex-1 ${
                            idx < ORDER_STAGES.length - 1
                              ? idx < activeStageIndex
                                ? 'bg-[#1F3A52]'
                                : 'bg-[#DFDFDA]'
                              : 'bg-transparent'
                          }`}
                        />
                      </div>
                      <p
                        className={`text-xs font-semibold ${
                          current
                            ? 'text-[#1F3A52]'
                            : completed
                              ? 'text-[#1A1A19]'
                              : 'text-[#787872]'
                        }`}
                      >
                        {stage.label}
                      </p>
                      <p className="text-xs text-[#5C5C58] leading-relaxed">
                        {stage.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-[#DFDFDA] text-xs">
              <div>
                <dt className="text-[#787872] mb-1">Parcel Contents</dt>
                <dd className="text-[#1A1A19] space-y-1">
                  {tracking.itemSummaries.map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
                </dd>
              </div>
              <div>
                <dt className="text-[#787872] mb-1">Carrier &amp; Tracking</dt>
                <dd className="text-[#1A1A19] font-mono">
                  {tracking.carrier ? tracking.carrier : 'Assigning carrier'}
                  {tracking.trackingCode ? ` · ${tracking.trackingCode}` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-[#787872] mb-1">Order Total</dt>
                <dd className="text-[#1A1A19] font-mono font-medium tabular-nums">
                  {formatMoney(tracking.totalCents)} · {tracking.itemCount} item{tracking.itemCount === 1 ? '' : 's'}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </section>

      {/* Signed-in Customer Order History */}
      {showHistorySection && (
        <section className="pt-10 border-t border-[#DFDFDA] space-y-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl font-semibold text-[#1A1A19]">
                Your Order History
              </h2>
              <p className="text-sm text-[#5C5C58] mt-1">
                Private receipts and shipping addresses linked to your account.
              </p>
            </div>
          </div>

          {!user ? (
            <div className="border border-[#DFDFDA] bg-white p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-[#1A1A19]">Sign in to view past orders</p>
                <p className="text-xs text-[#5C5C58] mt-1">
                  Only the signed-in customer or studio vendor can view private shipping receipts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="px-5 py-2.5 bg-[#1A1A19] text-white text-xs font-medium hover:bg-[#1F3A52] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Sign in with Google
              </button>
            </div>
          ) : loadingOrders ? (
            <p className="text-sm text-[#5C5C58]">Loading your orders...</p>
          ) : orders.length === 0 ? (
            <div className="border border-[#DFDFDA] bg-white p-8 flex items-center gap-4 text-sm text-[#5C5C58]">
              <PackageCheck size={20} className="text-[#787872] shrink-0" />
              <span>You haven’t placed any orders yet with {user.email}.</span>
            </div>
          ) : (
            <div className="divide-y divide-[#DFDFDA] border-t border-b border-[#DFDFDA] bg-white">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="p-5 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C5C58]">
                      <span className="font-mono font-medium text-[#1A1A19]">
                        {order.orderNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{order.status.replace('_', ' ')}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTimestamp(order.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{order.paymentReference}</span>
                    </div>
                    <p className="text-sm text-[#1A1A19]">
                      {order.items.map((item) => `${item.quantity}× ${item.title}`).join(', ')}
                    </p>
                    <p className="text-xs text-[#787872]">
                      Ship to {order.customerName}, {order.shippingAddress} {order.postalCode}
                    </p>
                  </div>

                  <div className="flex items-center gap-5 shrink-0">
                    <span className="font-mono text-sm font-medium text-[#1A1A19] tabular-nums">
                      {formatMoney(order.totalCents)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void runLookup(order.orderNumber)}
                      className="px-4 py-2 border border-[#1A1A19] text-xs font-medium text-[#1A1A19] hover:bg-[#1A1A19] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Track
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
