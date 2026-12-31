import React, { useEffect, useState } from 'react';
import { Minus, Plus, Star, Trash2, X } from 'lucide-react';
import { useAuth } from './AuthContext';
import { ProductVisual } from './ProductVisual';
import {
  deleteReview,
  fetchProductReviews,
  submitReview,
} from '../lib/storeService';
import { INITIAL_DEMO_REVIEWS } from '../lib/catalog';
import {
  formatMoney,
  formatTimestamp,
  type Product,
  type Review,
  VALIDATION,
} from '../types/store';

interface ProductDetailModalProps {
  product: Product | null;
  isCatalogLive: boolean;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number) => void;
}

function StarRow({
  rating,
  size = 14,
  interactive = false,
  onSelect,
}: {
  rating: number;
  size?: number;
  interactive?: boolean;
  onSelect?: (value: number) => void;
}) {
  return (
    <div className="flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= Math.round(rating);
        if (interactive && onSelect) {
          return (
            <button
              key={star}
              type="button"
              onClick={() => onSelect(star)}
              className="p-0.5 cursor-pointer hover:opacity-80 transition-opacity"
              aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
            >
              <Star
                size={size}
                className={
                  filled
                    ? 'fill-[#1F3A52] text-[#1F3A52]'
                    : 'fill-none text-[#C6C6BF]'
                }
              />
            </button>
          );
        }
        return (
          <Star
            key={star}
            size={size}
            className={
              filled
                ? 'fill-[#1F3A52] text-[#1F3A52]'
                : 'fill-none text-[#C6C6BF]'
            }
          />
        );
      })}
    </div>
  );
}

export function ProductDetailModal({
  product,
  isCatalogLive,
  onClose,
  onAddToCart,
}: ProductDetailModalProps) {
  const { user, isAdmin, signInWithGoogle } = useAuth();
  const [quantity, setQuantity] = useState(1);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewNotice, setReviewNotice] = useState('');

  useEffect(() => {
    if (!product) return;
    setQuantity(1);
    setReviewError('');
    setReviewNotice('');

    let cancelled = false;
    async function loadReviews() {
      if (!product) return;
      if (!isCatalogLive) {
        const preview = INITIAL_DEMO_REVIEWS.filter((r) => r.productId === product.id).map(
          (r, idx) => ({
            id: `preview-${idx}`,
            productId: r.productId,
            authorId: 'studio',
            authorName: r.authorName,
            rating: r.rating,
            title: r.title,
            body: r.body,
            verifiedPurchase: r.verifiedPurchase,
            createdAt: new Date(Date.now() - (idx + 3) * 86400000 * 5),
            updatedAt: new Date(Date.now() - (idx + 3) * 86400000 * 5),
          }),
        );
        setReviews(preview);
        return;
      }

      setLoadingReviews(true);
      try {
        const data = await fetchProductReviews(product.id);
        if (!cancelled) setReviews(data);
      } catch {
        if (!cancelled) setReviews([]);
      } finally {
        if (!cancelled) setLoadingReviews(false);
      }
    }

    void loadReviews();
    return () => {
      cancelled = true;
    };
  }, [product, isCatalogLive]);

  useEffect(() => {
    if (!product) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const avgRating =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;
  const outOfStock = product.stock <= 0;

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError('');
    setReviewNotice('');

    if (!user) {
      setReviewError('Please sign in with Google to publish a review.');
      return;
    }
    if (!isCatalogLive) {
      setReviewError('Studio catalog must be initialized by the vendor before saving new reviews.');
      return;
    }
    const cleanTitle = reviewTitle.trim();
    const cleanBody = reviewBody.trim();
    if (cleanTitle.length < 2 || cleanTitle.length > VALIDATION.maxReviewTitle) {
      setReviewError(`Please enter a headline (2–${VALIDATION.maxReviewTitle} characters).`);
      return;
    }
    if (cleanBody.length < 10 || cleanBody.length > VALIDATION.maxReviewBody) {
      setReviewError(`Please share at least 10 characters in your review.`);
      return;
    }

    setSubmittingReview(true);
    try {
      await submitReview({
        productId: product.id,
        authorId: user.uid,
        authorName: user.displayName || user.email?.split('@')[0] || 'Collector',
        rating: reviewRating,
        title: cleanTitle,
        body: cleanBody,
        verifiedPurchase: true,
      });
      const updated = await fetchProductReviews(product.id);
      setReviews(updated);
      setReviewTitle('');
      setReviewBody('');
      setReviewRating(5);
      setReviewNotice('Thank you. Your review has been published.');
    } catch {
      setReviewError('Could not save your review. Ensure your Google account email is verified.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    try {
      await deleteReview(product.id, reviewId);
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
    } catch {
      setReviewError('Unable to delete review.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 md:p-8"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
    >
      <div
        className="bg-[#F8F8F6] border border-[#DFDFDA] w-full max-w-5xl max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-[#F8F8F6]/95 backdrop-blur-sm border-b border-[#DFDFDA]">
          <div className="flex items-center gap-2 text-xs text-[#5C5C58] font-mono">
            <span>{product.category}</span>
            <span aria-hidden="true">/</span>
            <span>{product.sku}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#1A1A19] hover:bg-[#EFEFEB] transition-colors cursor-pointer"
            aria-label="Close product details"
          >
            <X size={18} />
          </button>
        </div>

        {/* Contiguous Purchase Module */}
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch border-b border-[#DFDFDA]">
          <div className="lg:col-span-7 bg-[#EFEFEB] aspect-[4/3] lg:aspect-auto lg:min-h-[440px]">
            <ProductVisual
              title={product.title}
              imageUrl={product.imageUrl}
              visualKey={product.visualKey}
            />
          </div>

          <div className="lg:col-span-5 p-6 md:p-8 flex flex-col justify-between bg-white">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#5C5C58] mb-3">
                <span>{product.makerName}</span>
                <span aria-hidden="true">·</span>
                <span>{product.origin}</span>
              </div>

              <h2
                id="pdp-title"
                className="font-display text-3xl md:text-4xl font-semibold text-[#1A1A19] leading-tight text-balance mb-3"
              >
                {product.title}
              </h2>

              <div className="flex items-baseline justify-between gap-4 pb-5 mb-5 border-b border-[#DFDFDA]">
                <span className="font-mono text-xl font-medium text-[#1A1A19] tabular-nums">
                  {formatMoney(product.priceCents)}
                </span>
                <span className="text-xs text-[#5C5C58] tabular-nums">
                  {outOfStock
                    ? 'Out of stock'
                    : product.stock <= product.lowStockThreshold
                      ? `Only ${product.stock} left`
                      : `${product.stock} in stock`}
                </span>
              </div>

              <p className="text-sm text-[#3F3F3B] leading-relaxed mb-6">
                {product.description}
              </p>

              <dl className="space-y-2.5 text-xs mb-6 pb-6 border-b border-[#DFDFDA]">
                <div className="flex justify-between gap-4">
                  <dt className="text-[#787872] shrink-0">Materials</dt>
                  <dd className="text-[#1A1A19] text-right">{product.materials}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#787872] shrink-0">Dimensions</dt>
                  <dd className="text-[#1A1A19] text-right tabular-nums">{product.dimensions}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#787872] shrink-0">Dispatch</dt>
                  <dd className="text-[#1A1A19] text-right">{product.leadTime}</dd>
                </div>
              </dl>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex items-center border border-[#C6C6BF] bg-[#F8F8F6]">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1 || outOfStock}
                    className="w-10 h-11 flex items-center justify-center text-[#1A1A19] disabled:opacity-40 cursor-pointer"
                    aria-label="Decrease quantity"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="w-10 text-center font-mono text-sm tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(product.stock || 1, q + 1))}
                    disabled={quantity >= product.stock || outOfStock}
                    className="w-10 h-11 flex items-center justify-center text-[#1A1A19] disabled:opacity-40 cursor-pointer"
                    aria-label="Increase quantity"
                  >
                    <Plus size={14} />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => {
                    onAddToCart(product, quantity);
                    onClose();
                  }}
                  className="flex-1 h-11 px-6 bg-[#1F3A52] text-white text-sm font-medium hover:bg-[#172C3F] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {outOfStock
                    ? 'Sold Out'
                    : `Add to Bag · ${formatMoney(product.priceCents * quantity)}`}
                </button>
              </div>
              <p className="text-xs text-[#787872]">
                Free insured pan-India shipping on orders above ₹2,500. UPI, Cards &amp; Cash on Delivery available.
              </p>
            </div>
          </div>
        </div>

        {/* Customer Reviews Section */}
        <div className="p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4 space-y-6">
            <div>
              <h3 className="font-display text-2xl font-semibold text-[#1A1A19] mb-2">
                Collector Reviews
              </h3>
              {reviews.length > 0 ? (
                <div className="flex items-center gap-3">
                  <span className="font-mono text-2xl font-medium tabular-nums">
                    {avgRating.toFixed(1)}
                  </span>
                  <div>
                    <StarRow rating={avgRating} />
                    <p className="text-xs text-[#5C5C58] mt-1 tabular-nums">
                      Based on {reviews.length} review{reviews.length === 1 ? '' : 's'}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[#5C5C58]">No reviews yet for this piece.</p>
              )}
            </div>

            {reviews.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#DFDFDA]">
                {[5, 4, 3, 2, 1].map((stars) => {
                  const count = reviews.filter((r) => Math.round(r.rating) === stars).length;
                  const pct = reviews.length ? Math.round((count / reviews.length) * 100) : 0;
                  return (
                    <div key={stars} className="flex items-center gap-3 text-xs text-[#5C5C58]">
                      <span className="w-8 font-mono tabular-nums">{stars} ★</span>
                      <div className="flex-1 h-1.5 bg-[#E3E3DE]">
                        <div
                          className="h-full bg-[#1F3A52]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-6 text-right font-mono tabular-nums">{count}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Write a Review Form */}
            <div className="pt-6 border-t border-[#DFDFDA]">
              <h4 className="text-sm font-semibold text-[#1A1A19] mb-3">
                Write a review
              </h4>
              {!user ? (
                <div className="space-y-3">
                  <p className="text-xs text-[#5C5C58] leading-relaxed">
                    Sign in to share your impressions with fellow collectors.
                  </p>
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="w-full py-2.5 px-4 border border-[#1A1A19] text-xs font-medium text-[#1A1A19] hover:bg-[#1A1A19] hover:text-white transition-colors cursor-pointer"
                  >
                    Sign in with Google
                  </button>
                </div>
              ) : (
                <form onSubmit={handleReviewSubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs text-[#5C5C58] mb-1">Rating</label>
                    <StarRow
                      rating={reviewRating}
                      size={18}
                      interactive
                      onSelect={setReviewRating}
                    />
                  </div>
                  <div>
                    <label htmlFor="review-title" className="block text-xs text-[#5C5C58] mb-1">
                      Headline
                    </label>
                    <input
                      id="review-title"
                      type="text"
                      value={reviewTitle}
                      onChange={(e) => setReviewTitle(e.target.value)}
                      maxLength={VALIDATION.maxReviewTitle}
                      placeholder="Summarize your impression"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF] text-[#1A1A19]"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="review-body" className="block text-xs text-[#5C5C58] mb-1">
                      Review
                    </label>
                    <textarea
                      id="review-body"
                      rows={3}
                      value={reviewBody}
                      onChange={(e) => setReviewBody(e.target.value)}
                      maxLength={VALIDATION.maxReviewBody}
                      placeholder="Share details on texture, glaze, packaging, or finish."
                      className="w-full px-3 py-2 text-sm bg-white border border-[#C6C6BF] text-[#1A1A19] resize-y"
                      required
                    />
                  </div>
                  {reviewError && <p className="text-xs text-[#8A2C2C]">{reviewError}</p>}
                  {reviewNotice && <p className="text-xs text-[#1F3A52]">{reviewNotice}</p>}
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="w-full py-2.5 px-4 bg-[#1A1A19] text-white text-xs font-medium hover:bg-[#1F3A52] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {submittingReview ? 'Publishing...' : 'Publish Review'}
                  </button>
                </form>
              )}
            </div>
          </div>

          <div className="lg:col-span-8">
            {loadingReviews ? (
              <p className="text-sm text-[#5C5C58]">Loading reviews...</p>
            ) : reviews.length === 0 ? (
              <div className="border border-[#DFDFDA] bg-white p-8 text-sm text-[#5C5C58]">
                Be the first collector to review this piece.
              </div>
            ) : (
              <div className="divide-y divide-[#DFDFDA] border-t border-[#DFDFDA]">
                {reviews.map((review) => {
                  const canDelete =
                    isCatalogLive &&
                    user &&
                    (user.uid === review.authorId || isAdmin);
                  return (
                    <article key={review.id} className="py-5">
                      <div className="flex items-start justify-between gap-4 mb-2">
                        <div>
                          <div className="flex items-center gap-2.5 mb-1">
                            <StarRow rating={review.rating} size={13} />
                            <h4 className="text-sm font-semibold text-[#1A1A19]">
                              {review.title}
                            </h4>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-[#787872]">
                            <span>{review.authorName}</span>
                            {review.verifiedPurchase && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#1F3A52]">Verified Collector</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>{formatTimestamp(review.createdAt)}</span>
                          </div>
                        </div>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteReview(review.id)}
                            className="p-1.5 text-[#787872] hover:text-[#8A2C2C] transition-colors cursor-pointer"
                            aria-label="Delete review"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                      <p className="text-sm text-[#3F3F3B] leading-relaxed">
                        {review.body}
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
