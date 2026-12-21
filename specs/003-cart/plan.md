# 003 — Cart: technical plan

- **Spec:** [spec.md](spec.md)
- **Design:** [`design/web.pen`](../../design/web.pen), page "Cart": `Cart` (quantity at max on the first line, at min on the second), `Cart — empty`;
  "Quantity stepper" and "Empty state" on "Design system"

## Routes

| Path | Component | Guard | Notes |
|---|---|---|---|
| `/cart` | `CartPage` | — (public) | Title "Your cart · nest shop". The catalog's "In cart ✓" link and the header cart button lead here |

## Components

| Component | Kind | Does |
|---|---|---|
| `CartPage` | smart | Title, then: lines + order summary, empty state, or the catalog's loading / error state |
| `CartLineItem` | presentational | Input `line` (product + quantity); outputs `quantityChange`, `remove`. Category cover, name, "Category · $x each", stepper, line total, remove (trash) button; "Max 10 per product" at the max |
| `QuantityStepper` | presentational | − / value / +, input `value`, `min`, `max`; output `valueChange`. A button at its bound is disabled |
| `OrderSummary` | presentational | Items (sum of quantities), total, "Place order" link to `/checkout` (004), sign-in note while signed out |
| `EmptyState` | presentational (`ui/`) | Icon, title, text, one action. Reused by 005 (no orders yet) |

The catalog's error block ("Could not load products" + "Try again") moves to `ui/` as `LoadError`, used by both pages.

## State

`CartService` (from 002) grows:

- **Lines** `{ productId, quantity }`, quantity kept within 1–10 (`setQuantity` clamps; `MAX_QUANTITY = 10`).
  The API accepts up to 100; the UI is stricter on purpose (spec).
- **`remove(productId)`, `clear()`.**
- **Joined view** for the page: `items = computed(lines × catalog)` → `{ product, quantity, lineTotal }`, plus `total`
  (cents, integer sums). Names and prices always come from the catalog (AC-1.3).
- **Prune unknown products** (AC-1.3): an `effect` removes lines whose product is not in the catalog,
  only when the catalog `status` is `ready` (while loading or after an error the list is empty, which must not wipe the cart).
- **Persistence** (AC-3.1): `localStorage['nest-shop.cart']`, written by an `effect` on every change,
  read once at start. What we read is validated (array of `{ productId: string, quantity: int 1–10 }`,
  anything else is dropped): the storage is user-editable input.
- **Clear on sign-out** (AC-3.2): `Header.signOut()` calls `cart.clear()` after `auth.logout()`.
  Not on an expired session (001 AC-4.2): the user did not ask to leave, they sign in again and keep the cart.

The header count stays "items" (sum of quantities), like the summary's "Items".

Because `CartService` now injects `CatalogService` (to prune), the catalog loads at app start on any page.
That is one small request (8 products) and keeps the header count honest.

## API calls and error mapping

No new calls. `GET /products` through `CatalogService`:

| Catalog status | Cart page shows |
|---|---|
| `loading` | skeleton lines (cart not empty) / empty state (cart empty: nothing to load for) |
| `error` | `LoadError` with "Try again" (prices unknown: we can't show a total) |
| `ready` | lines + summary, or the empty state |

## Layout

Two columns from 1024px: lines (flex 1) and the summary panel (360px, sticky). Below: one column, summary under the lines.
Line on mobile: cover + name/meta on the first row, stepper + total + remove on the second.
Prices and quantities in `font-mono` (design system).

## Testing

| AC | Test type | Where |
|---|---|---|
| 1.1, 1.3 | unit | `CartService` (joined items, totals in cents, prune only when the catalog is ready) |
| 2.1, 2.2 | unit + component | `CartService` (`setQuantity` clamps, `remove`); `QuantityStepper` (bounds disable buttons); `CartLineItem` |
| 3.1 | unit | `CartService` reads / writes `localStorage`, ignores corrupt data |
| 3.2 | component | `Header`: sign out empties the cart |
| 1.1, 1.2 | component | `CartPage`: lines + summary, empty state, catalog error |
| 1.1, 2.1, 3.1 | e2e | add 2 products → `/cart` → + / − / remove → totals → reload keeps the cart |

## Risks and decisions

- **`localStorage`, not a server cart** (000-product: the cart lives in the browser). Per browser, not per user:
  sign-in keeps it (AC-3.1), sign-out clears it for shared devices (AC-3.2).
- **Effects for prune and persist**, not calls sprinkled over the mutating methods: one place each, and they
  react to any change (including ones a later feature adds). Effects write to storage / other signals only in
  these two places.
- **Tabs are not synced** (no `storage` event listener): two open tabs may disagree until reload. Out of scope.

## Open questions

- The design's header badge shows 3 (lines) while the summary says "Items 13" (quantities). Plan: show items in both.
  If the badge should count lines, it's a one-line change.
- "Place order" goes to `/checkout`, which 004 adds. Until then the link has no route.
