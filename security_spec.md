# Kiln & Loom Security Specification (Payload-First TDD)

## 1. Data Invariants

1. Only verified studio admins (`aadityasaini2022@gmail.com` with `email_verified == true` or `/admins/{uid}` existence) may create, edit pricing/descriptions, change visibility, or delete catalog documents in `/products/{productId}`.
2. Verified signed-in customers may only decrement `stock` downward (never raise it or modify `priceCents`/`title`) by at most 20 units per operation during checkout.
3. A review in `/products/{productId}/reviews/{reviewId}` must reference an existing parent product, match `authorId == request.auth.uid`, enforce rating `1..5`, and expose zero PII.
4. Every order created in `/orders/{orderId}` must start with `status == 'confirmed'`, belong to `customerId == request.auth.uid`, enforce bounded `items` (`1..20`), validate server timestamps (`request.time`), and atomically create a matching non-PII `/tracking/{orderNumber}` document via `existsAfter`.
5. `/orders/{orderId}` and `/users/{userId}` contain PII (`email`, `phone`, `shippingAddress`). Access is strictly limited to the document owner or verified admin (`allow list` checks `resource.data.customerId == request.auth.uid || isAdmin()`).
6. `/tracking/{orderNumber}` holds zero PII and supports exact-ID `get` only (`allow list: if false`).
7. Terminal orders (`delivered` or `cancelled`) cannot be modified by non-admins, and customers cannot change order status, totals, or payment verification.
8. Admin membership documents in `/admins/{adminId}` are read-only from client SDKs to eliminate self-promotion.

## 2. Adversarial "Dirty Dozen" Payloads

1. **Identity Spoofing on Order**: Authenticated user `alice` attempts to create `/orders/KL-2026-SPOOF1` with `customerId: "bob"`. Expected: `PERMISSION_DENIED`.
2. **Email Spoofing Admin Escalation**: User with `email: "aadityasaini2022@gmail.com"` and `email_verified: false` attempts to write `/products/hacked`. Expected: `PERMISSION_DENIED`.
3. **Shadow Field Injection on Product**: Admin or user attempts to create `/products/item-1` with extra ghost field `isVerified: true`. Expected: `PERMISSION_DENIED`.
4. **Price Tampering by Customer**: Customer attempts to update `/products/kuro-indigo-vessel` with `affectedKeys: ['priceCents', 'updatedAt']` setting `priceCents: 1`. Expected: `PERMISSION_DENIED`.
5. **Stock Inflation Attack**: Customer attempts to update `/products/kuro-indigo-vessel` setting `stock: 9999` (greater than existing stock). Expected: `PERMISSION_DENIED`.
6. **Status Shortcutting on Order Create**: Customer attempts to create `/orders/KL-2026-SKIP01` with `status: "delivered"` and `paymentStatus: "paid"`. Expected: `PERMISSION_DENIED`.
7. **Orphaned Review Injection**: Customer attempts to create `/products/nonexistent-id/reviews/rev-1`. Expected: `PERMISSION_DENIED` (`exists()` parent gate).
8. **Missing Companion Tracking Doc**: Customer creates `/orders/KL-2026-NOTRK1` without writing `/tracking/KL-2026-NOTRK1` in the same batch. Expected: `PERMISSION_DENIED` (`existsAfter()` atomicity gate).
9. **PII Blanket Read / Query Scraping**: Customer `alice` attempts `get` on `/orders/bob-order` or unscoped `list` on `/orders`. Expected: `PERMISSION_DENIED`.
10. **Public Tracking Enumeration**: Anonymous caller attempts `list` on `/tracking`. Expected: `PERMISSION_DENIED`.
11. **ID Poisoning**: Caller attempts to create `/products/` with a 500-character ID containing invalid characters (`../../`). Expected: `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Customer creates `/orders/KL-2026-TIME01` with `createdAt: "1999-01-01T00:00:00Z"` instead of `request.time`. Expected: `PERMISSION_DENIED`.
