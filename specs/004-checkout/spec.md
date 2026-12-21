# 004 — Checkout and payment status

- **Status:** Draft
- **Depends on:** 001-auth, 003-cart, `POST /api/orders`, `GET /api/orders/{id}`
- **Design:** [`design/web.pen`](../../design/web.pen), page "Checkout & order": `Order — pending`, `Order — paid`, `Order — cancelled`, `Order — still processing`, `Order — not found`, `Cart — placing order`, `Cart — products unavailable` (signed-out cart: page "Cart")

## Goal

The customer places the order with one click and watches it get paid (or declined) live.
This is where the asynchronous backend (order → payment → status) becomes visible.

## User stories

- **US-1.** As a customer, I want to place an order from my cart, so that I can buy the products.
- **US-2.** As a customer, I want to see the payment result without reloading, so that I know if the purchase worked.

## Acceptance criteria

### US-1 Place the order

- **AC-1.1** Given a non-empty cart and I am signed out, when I click "Place order", then I am taken to sign in
  and come back to the cart afterwards (cart unchanged).
- **AC-1.2** Given I am signed in, when I click "Place order", then the order is created, the cart is emptied
  and I am taken to `/orders/{id}`.
- **AC-1.3** While the order is being created, the button is disabled and shows progress (no double order).
- **AC-1.4** If the API answers 400 (a product no longer exists), then I see "Some products are no longer available",
  the catalog is reloaded and the cart is kept.

### US-2 Payment status

- **AC-2.1** Given a `PENDING` order, then the page shows "Payment in progress" and checks the status every second
  until it is `PAID` or `CANCELLED`, without a reload.
- **AC-2.2** Given `PAID`, then I see "Paid" in green, the items, quantities, unit prices and total.
- **AC-2.3** Given `CANCELLED`, then I see "Cancelled" in red and the reason from the API
  (e.g. "Card declined: amount exceeds limit").
- **AC-2.4** If the order is still `PENDING` after 30 seconds, polling stops and I see
  "Still processing. Check again later." with a "Refresh" button.
- **AC-2.5** Given the id of an order that is not mine or does not exist, then I see "Order not found".

## States to design

| Screen | States |
|---|---|
| Cart (checkout button) | signed out, signed in, submitting, products unavailable |
| Order | pending, paid, cancelled (with reason), still processing, not found |

## API

| Method | Path | Success | Errors |
|---|---|---|---|
| POST | `/api/orders` `{ items: [{ productId, quantity }] }` | 201 order (`PENDING`) | 400 validation / unknown product, 401 |
| GET | `/api/orders/{id}` | 200 order `{ id, status, items[], totalAmount, cancelReason, createdAt }` | 404 not found or not mine, 401 |

Order items have `productId`, `quantity`, `unitPrice` (price at order time); names come from the catalog.

## Out of scope

- Payment form, addresses, delivery, retrying a cancelled payment.
- Server push (WebSocket / SSE): polling is enough here.

## Open questions

- None.
