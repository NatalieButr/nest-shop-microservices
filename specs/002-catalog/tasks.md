# 002 — Catalog: tasks

- **Plan:** [plan.md](plan.md)

Ordered. Each task is small (one sitting), ends green (lint, tests, build) and refers to the
acceptance criteria it covers.

- [x] **T1.** `formatMoney` + `money` pipe, `CATEGORIES` (label, icon, colour token) — covers AC-1.1 —
  done when: unit tests for `$4.99`, `$1,000.00` and every category pass.
- [x] **T2.** `CatalogService` with `resource()` (loading, error, `reload`) — covers AC-1.2 —
  done when: unit tests for 200, 503 and reload pass.
- [x] **T3.** `CategoryChip`, `ProductCard` (default, in cart), `ProductCardSkeleton` — covers AC-1.1, 2.2 —
  done when: component tests pass and the card matches the design in the browser.
- [x] **T4.** `CatalogPage` on `/`: grid 3 / 2 / 1, loading skeletons, error with "Try again" — covers AC-1.1–1.3 —
  done when: component tests pass.
- [x] **T5.** `CartService` (add, has, count), "Add to cart" wired, cart button with count in `Header` — covers AC-2.1, 2.2 —
  done when: unit and component tests pass.
- [ ] **T6.** e2e: 8 cards, columns at 1280 / 800 / 375, add to cart → count 1 → "In cart" — covers AC-1.1, 1.3, 2.1, 2.2 —
  done when: green in CI.
