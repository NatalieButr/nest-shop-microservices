# 005 — Personal account: my orders: technical plan

- **Spec:** [spec.md](spec.md)
- **Design:** [`design/web.pen`](../../design/web.pen), page "My orders": `My orders`, `My orders — loading`, `My orders — empty`, `My orders — error`;
  "Status badge" and "Empty state" in `design-system.md`

## Routes

| Path | Component | Guard | Notes |
|---|---|---|---|
| `/orders` | `OrdersPage` | `authGuard` | Title "My orders · nest shop". Signed out → `/sign-in?returnUrl=/orders` and back (001 AC-4.1, AC-1.5) |
| `/orders/:id` | `OrderPage` (004) | `authGuard` | Unchanged; a row links here (AC-1.2) |

The header gets a "My orders" link in the main navigation, shown only when signed in (`routerLinkActive` like "Catalog").
On `/orders/:id` it is not marked active: `exact: true`, the order page is not the list.
Below 640px the navigation is hidden (002), so a `receipt` icon link (`aria-label="My orders"`, 44 × 44) sits next to
the account icon instead; each of the two is `display: none` at the other width, so only one is in the accessibility tree.

## Components

| Component | Kind | Does |
|---|---|---|
| `OrdersPage` | smart | Loads `GET /api/orders`; shows the list, the placeholder, "No orders yet" or "Could not load orders" |
| `OrderRow` | presentational | Input `order`. One link to `/orders/{id}`: short id (`shortOrderId`, 004), date, "N items", total (`MoneyPipe`), `StatusBadge` (004) |
| `EmptyState`, `LoadError` (`ui/`) | presentational | Reused: "No orders yet" + "Browse the catalog"; "Could not load orders" + "Try again" |

"N items" counts quantities (2 × icon pack + 1 gift card = 3 items), like the cart badge in the header (003).

## State

- No service: the list is read by one page only. `resource()` in `OrdersPage` over `api.invoke(ordersFindAll)`,
  like `CatalogService` (002): `status`, `value`, `reload` for "Try again".
- Not cached: every visit loads the list again, statuses may have changed since (a `PENDING` order becomes `PAID`).
- No polling here (spec: out of scope). A `PENDING` order shows "Payment in progress"; its page (004) polls.
- Nothing survives a reload; nothing in `localStorage`.

## API calls and error mapping

| Call | Success → UI | Error → UI |
|---|---|---|
| `GET /api/orders` | 200 `[]` → "No orders yet" (AC-1.3) · 200 `[...]` → rows in the order the API gives (AC-1.1) | 401 → `sessionExpiredInterceptor` (001) · 5xx / network → "Could not load orders" + "Try again" (AC-1.4) |

**Order:** newest first is the API's job (backend task below), the client does not re-sort. One place decides the order,
and it will also hold when the list gets pagination (sorting a page on the client would be wrong).

### Backend: `GET /orders` newest first (Natalie)

- `OrdersService.findAllForUser` returns the user's orders by `createdAt DESC`. Today `findBy({ userId })`: Postgres
  gives no order without `ORDER BY`, it only looks stable on a small table.
- Failing unit test is ready in `apps/orders/src/orders/orders.service.spec.ts` ("returns the newest orders first").
  The in-memory repository honours `find({ where, order: { createdAt } })`.
- Index: `orders.user_id` is indexed; for a large table `(user_id, created_at DESC)` would serve the query without a sort.
  Not needed at this size, a good interview topic.
- OpenAPI: the gateway method's summary says "newest first" (contract re-exported, no schema change).

## Accessibility

- `h1` "My orders"; the list is `<ul aria-label="Orders">`, one link per order: its accessible name is its text
  (id, date, items, total, status), so a screen reader lists the orders meaningfully.
- Loading: `aria-busy` placeholder + a visually hidden `role=status` "Loading your orders" (same as the cart, 003).
- Status = badge text + icon, never colour only (004).

## Testing

| AC | Test type | Where |
|---|---|---|
| 1.1 (order) | unit (backend) | `OrdersService.findAllForUser`: newest first |
| 1.1, 1.2 | component | `OrderRow`: id, date, items, total, badge; link to `/orders/{id}` |
| 1.1, 1.3, 1.4 | component | `OrdersPage` (`HttpTestingController`): rows in API order, empty, loading, error + "Try again" |
| 1.1 | component | `Header`: "My orders" only when signed in |
| 1.1, 1.2, 1.3, 1.5 | e2e | sign up → `/orders` empty → two orders (paid, declined) → list newest first with statuses → click → order page; signed out `/orders` → sign in → back |

## Risks and decisions

- **No client sort** (see above). If the backend task is not done, the list order is whatever Postgres returns;
  the e2e catches it.
- **Same `createdAt`:** two orders of one user in one millisecond have no defined order. Not a real case for a person
  clicking "Place order"; a tie-breaker (`id`) would fix it if it mattered.
- **No pagination** (spec: out of scope). Fine for a demo; a real shop would page (`limit` + cursor on `created_at`).
- Design not checked (Pencil unavailable): layout from `design-system.md`, verify the frames later.

## Open questions

- None.
