# 004 — Checkout and payment status: technical plan

- **Spec:** [spec.md](spec.md)
- **Design:** [`design/web.pen`](../../design/web.pen), page "Checkout & order": `Order — pending`, `Order — paid`, `Order — cancelled`,
  `Order — still processing`, `Order — not found`, `Cart — placing order`, `Cart — products unavailable`;
  "Status badge" and "Order timeline" in `design-system.md`

## Routes

| Path | Component | Guard | Notes |
|---|---|---|---|
| `/cart` | `CartPage` (003) | — | "Place order" becomes a button here: there is no `/checkout` page (the design places the order from the cart) |
| `/orders/:id` | `OrderPage` | `authGuard` | Title "Order · nest shop". `id` arrives as a component input (`withComponentInputBinding`) |

The 003 link to `/checkout` goes away.

## Components

| Component | Kind | Does |
|---|---|---|
| `OrderSummary` (003) | presentational | Grows inputs `placing`, `error` and output `placeOrder`. "Place order" is a `button appButton` with `loading` (AC-1.3); "Some products are no longer available" alert (AC-1.4) |
| `CartPage` (003) | smart | Wires the summary to `CheckoutService` |
| `OrderPage` | smart | Provides `OrderTracker`, tracks the `id` input. Header: `h1` "Order #3F2A91C4" (or "Order" while loading, "Order not found"), placed date, status badge in a `role=status` region. Cancelled → danger alert "The payment did not go through" + `cancelReason`; still processing → info alert with "Refresh"; then "Progress" (timeline) and "Items" cards. Shows the placeholder until the catalog (names) is loaded |
| `StatusBadge` | presentational (`ui/`) | Input `status`. Pill with icon and label: pending (animated dot, "Payment in progress"), paid ("Paid"), cancelled ("Cancelled"). Reused by 005 |
| `OrderTimeline` | presentational | Input `status`. "Order created" → "Payment in progress" → "Payment result" while pending; "Payment processed" → "Paid" / "Cancelled" after. `aria-current=step` on the current step, its state spoken (not colour only) |
| `OrderItems` | presentational | Inputs `lines` (from `orderLines(order, catalog.find)`: name and category from the catalog, price at order time) and `total` (the order's `totalAmount`). Quantity × unit price, line total, order total; all money in `font-mono` |

`shortOrderId(id)` in `shared/` (first 8 hex chars, upper case: `#3F2A91C4`), reused by 005.

## State

### Placing the order — `CheckoutService` (`checkout/`)

- Provided by `CartPage`, not the root: an error message belongs to that visit of the cart page.
- `placing` signal; `error` signal: `unavailable` (400) | `failed` (5xx, network) | `null`. A new attempt clears it.
- `placeOrder()`:
  - **Signed out** (AC-1.1): navigate to `/sign-in?returnUrl=/cart`. 001 already returns to `returnUrl`;
    the cart is in `localStorage`, so it is unchanged. The customer clicks "Place order" again (as the spec says: back to the cart).
  - **Signed in** (AC-1.2): `POST /api/orders` with `cart.lines()`; on 201 navigate to `/orders/{id}`, then
    `cart.clear()` (clearing first would flash the empty cart while the order page loads).
  - Ignores a call while `placing` (AC-1.3, besides the disabled button).
- Nothing here survives a reload; the cart itself does (003).

### Tracking the order — `OrderTracker` (component-level provider of `OrderPage`)

- State signal: `loading` → `ready` (with `order`) | `not-found` | `error`; plus `stillProcessing` (AC-2.4).
- **Polling** (AC-2.1): `GET /api/orders/{id}` right away, then 1 s after the previous answer (not a fixed
  interval: requests never overlap on a slow network) while the status is `PENDING`.
- **Deadline** (AC-2.4): 30 s from the start of a polling round → stop, `stillProcessing = true`.
  "Refresh" starts a new round (one request now, then polling for another 30 s).
- Stops on `PAID` / `CANCELLED`, on not found, on 401, and when the page is destroyed (`DestroyRef`), so leaving the
  page leaves no timer behind.
- Every start (`track`, `refresh`) is a new round: an answer that arrives for an older round is ignored.
  "Try again" after a load error is the same `refresh()`.
- Written with `setTimeout` + `async/await` over `api.invoke`, not RxJS: the rest of the app uses Promises
  and signals, and Vitest fake timers drive it in unit tests.
- Product names come from `CatalogService` (already loaded, 002); an id missing from the catalog shows "Unknown product".

## API calls and error mapping

| Call | Success → UI | Error → UI |
|---|---|---|
| `POST /api/orders` | 201 → clear cart, `/orders/{id}` | 400 → "Some products are no longer available", `catalog.reload()`, cart kept (the 003 prune then drops the missing products only) · 401 → `sessionExpiredInterceptor` (001): sign in, back to `/cart` · 5xx / network → "Could not place the order. Try again." (not in the spec, see below) |
| `GET /api/orders/{id}` | 200 → render; poll while `PENDING` | 404, 400 (malformed id: the gateway's `ParseUUIDPipe`) → "Order not found" (AC-2.5) · 401 → interceptor · 5xx / network: first load → `LoadError` "Could not load the order" with "Try again"; during polling → ignored, the next tick retries (the deadline still applies) |

## Accessibility

- The status is announced: a `role=status` region holds the badge label, so "Payment in progress" → "Paid"
  is read out without moving focus.
- Badge = icon + text, never colour alone (design system). Animated dot off with `prefers-reduced-motion`.
- After placing the order, focus goes to the order page `h1` (like the 003 focus after remove).

## Testing

| AC | Test type | Where |
|---|---|---|
| 1.1, 1.2, 1.3, 1.4 | unit | `CheckoutService` (`HttpTestingController`): signed out → sign-in with returnUrl; 201 → cart cleared + navigate; no second POST while placing; 400 → unavailable + catalog reload, cart kept; 5xx → error |
| 1.3, 1.4 | component | `OrderSummary`: loading button, unavailable alert; `CartPage` wiring |
| 2.1, 2.4, 2.5 | unit | `OrderTracker` with fake timers: polls every second until PAID / CANCELLED, stops at 30 s, Refresh restarts, 404 / 400 → not found, stops on destroy |
| 2.2, 2.3 | component | `StatusBadge`, `OrderTimeline`, `OrderItems`, `OrderPage` states |
| 1.2, 2.1, 2.2, 2.3, 2.5 | e2e | sign up → add Linea Icon Pack → Place order → "Paid" with items and total; 2 × Architecture Workshop ($2,000 > `PAYMENT_DECLINE_ABOVE_CENTS` $1,000) → "Cancelled" + "Card declined: amount exceeds limit"; random uuid → "Order not found"; signed-out Place order → sign-in → back on `/cart` |

AC-2.4 (30 s) is unit-only: an e2e would need the payment to hang.

## Risks and decisions

- **Polling, not WebSocket / SSE** (spec, out of scope). 1 s × 30 s = at most 30 requests per order page.
  In the stack the saga finishes in well under a second, so the first or second poll usually sees the result.
- **No double order:** disabled button + `placing` guard in the client. A double click can't send two POSTs from
  this tab; two tabs still can. A server-side idempotency key (`Idempotency-Key` header → unique per user) would close
  that, out of scope here (backend step).
- **Cart cleared after 201 and the navigation, not before:** a failed POST keeps the cart.
- **"Could not place the order"** for 5xx / network is not in the spec: added so the button never just stops spinning.
  Spec to be updated.
- **Names from the catalog, prices from the order:** the order keeps `unitPrice` at order time, the catalog may
  change later; the page shows what was paid.

## Open questions

- Design not re-checked while writing this plan (Pencil unavailable). Verify layout and texts against the
  "Checkout & order" frames in T3 / T4 and update this plan if they differ.
- Does "Refresh" (AC-2.4) start a new 30 s polling round or fetch once? Plan: a new round.
