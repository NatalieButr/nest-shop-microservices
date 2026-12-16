# 003 — Cart: tasks

- **Plan:** [plan.md](plan.md)

Ordered. Each task is small (one sitting), ends green (lint, tests, build) and refers to the
acceptance criteria it covers.

- [x] **T1.** `CartService`: `setQuantity` (1–10), `remove`, `clear`, joined `items` and `total` from the catalog,
  prune unknown products when the catalog is ready — covers AC-1.1, 1.3, 2.1, 2.2 — done when: unit tests pass.
- [ ] **T2.** `CartService` persistence in `localStorage` (validated read, write on change); clear on sign-out in
  `Header` — covers AC-3.1, 3.2 — done when: unit and header tests pass.
- [ ] **T3.** `QuantityStepper`, `CartLineItem`, `OrderSummary`; `EmptyState` and `LoadError` in `ui/` —
  covers AC-1.1, 2.1, 2.2 — done when: component tests pass and they match the design in the browser.
- [ ] **T4.** `CartPage` on `/cart`: lines + summary, empty state, loading / error, two columns from 1024px —
  covers AC-1.1, 1.2 — done when: component tests pass.
- [ ] **T5.** e2e: add → cart → + / − / remove → totals → reload keeps the cart; sign out empties it —
  covers AC-1.1, 2.1, 2.2, 3.1, 3.2 — done when: green in CI.
