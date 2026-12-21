# 002 — Catalog: technical plan

- **Spec:** [spec.md](spec.md)
- **Design:** [`design/web.pen`](../../design/web.pen), page "Catalog": `Catalog` (first card "In cart"), `Catalog — loading`, `Catalog — error`, `Catalog — mobile`;
  components "Product card", "Category chip", "Header" (cart button) on "Design system"

## Routes

| Path | Component | Guard | Notes |
|---|---|---|---|
| `/` | `CatalogPage` | — (public) | Title "Catalog · nest shop". Already the target after sign-in / sign-up / sign-out (001) |

## Components

| Component | Kind | Does |
|---|---|---|
| `CatalogPage` | smart | Heading, then one of: skeleton grid (loading), product grid, error state with "Try again" |
| `ProductCard` | presentational | Input `product`, `inCart`; output `add`. Cover, chip, name, description, price, "Add to cart" or "In cart ✓" link to `/cart` |
| `ProductCardSkeleton` | presentational | Same box as a card, grey blocks, no text |
| `CategoryChip` | presentational | Input `category`: soft background, strong text, icon |
| `Header` (001) | smart | Gets the cart button: link to `/cart`, count badge when the cart is not empty |

Category look in one place: `CATEGORIES: Record<ProductCategory, { label, icon, token }>` (`shared/category.ts`).
`Record` over the enum makes the compiler fail when the API adds a category and we forget it.
Colours come from the `--color-cat-<token>` / `--color-cat-<token>-soft` CSS variables (design system).

## State

- **`CatalogService`** (`providedIn: 'root'`): `products` = Angular `resource()` whose loader calls `productsFindAll`
  through the generated client. It loads once per app (not on every visit to `/`) and exposes
  `products` (empty while loading or after an error: the resource's `value()` throws in the error state),
  `status` (`loading | error | ready`), `reload()` for "Try again" and `find(id)` for the cart. The cart (003) reads the same products: names and prices
  always come from the current catalog (003 AC-1.3).
- **`CartService`** (`cart/cart.service.ts`, `providedIn: 'root'`), the part 002 needs: `lines` signal of `{ productId, quantity }`,
  `add(productId)` (quantity 1; no-op if already there), `has(productId)`, `count` = sum of quantities.
  003 adds quantities, remove, `localStorage` and clearing on sign-out.
- Money: `formatMoney(cents)` with `Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })`
  (`$4.99`, `$1,000.00`), and a `money` pipe on top. Cents stay integers everywhere; division happens only for display.

## API calls and error mapping

| Call | Success → UI | Error → UI |
|---|---|---|
| `GET /products` | product grid (AC-1.1) | any error (5xx, network) → "Could not load products", "Check your connection and try again.", "Try again" button → `reload()` (AC-1.2) |

The endpoint is public: `sessionExpiredInterceptor` (001) never sees a 401 here.

## Layout

CSS grid, no JS: 1 column below 640px, 2 columns from 640px, 3 from 1024px (AC-1.3). Gap 24 (`space-6`).
Card: cover 16:10 (`aspect-ratio`), body padding 16, footer with price and button. While loading: 6 skeleton cards,
the grid gets `aria-busy="true"` and a visually hidden "Loading products" status; the shimmer stops
with `prefers-reduced-motion`.

## Testing

| AC | Test type | Where |
|---|---|---|
| 1.1 | unit | `formatMoney`, `CATEGORIES` |
| 1.1, 2.2 | component | `ProductCard` (price, chip, "Add to cart" emits, "In cart" link) |
| 1.1, 1.2 | unit + component | `CatalogService` with `HttpTestingController`; `CatalogPage` loading / list / error + retry |
| 2.1 | unit + component | `CartService`; `CatalogPage` adds to cart; `Header` shows the count |
| 1.1, 1.3, 2.1, 2.2 | e2e | Playwright: 8 cards, 3 / 2 / 1 columns at 1280 / 800 / 375, add → header count 1 → "In cart" |

## Risks and decisions

- **`resource()` over a hand-written loading flag.** Status, error and reload come with it, and it is the
  current Angular way for async data in signals. `httpResource` would bypass the generated client, so we use
  `resource` with the client's Promise as loader. No `AbortSignal` support in the client: fine for one small request.
- **Load once, keep in memory.** The catalog is reference data (8 products, changed only by migrations);
  going back to `/` shows it at once. A reload of the page loads it again.
- **The "In cart ✓" link points to `/cart`, which 003 adds.** Until then that link has no route; 003 is the next feature.
- **Header on mobile:** the design shows a menu button (`Catalog — mobile`), but no spec says what the menu holds.
  Not part of 002; see open questions. Until then, below 640px the "Catalog" link is hidden (the logo links there too)
  and below 440px the logo text is visually hidden, so logo, cart, "Sign in" and "Sign up" fit on a 375px phone.

## Open questions

- Mobile header menu: what is in it (Catalog, My orders, account, sign out), and is it a dropdown or a sheet?
  Needs a small addition to 001 spec + design before we build it.
