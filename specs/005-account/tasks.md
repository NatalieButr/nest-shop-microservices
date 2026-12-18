# 005 — Personal account: my orders: tasks

- **Plan:** [plan.md](plan.md)

Ordered. Each task is small (one sitting), ends green (lint, tests, build) and refers to the
acceptance criteria it covers.

- [ ] **T1.** Backend (Natalie): `OrdersService.findAllForUser` returns newest first (`createdAt DESC`); gateway summary
  says so, contract re-exported — covers AC-1.1 — done when: "returns the newest orders first" is green, `openapi.json` in sync.
- [x] **T2.** `OrderRow`: short id, date, item count, total, status badge, link to `/orders/{id}` — covers AC-1.1, 1.2 —
  done when: component tests pass.
- [ ] **T3.** `OrdersPage` on `/orders` (`authGuard`): loading placeholder, list, "No orders yet", "Could not load orders"
  with "Try again" — covers AC-1.1, 1.3, 1.4, 1.5 — done when: component tests pass and it looks right in the browser.
- [ ] **T4.** Header: "My orders" link when signed in — covers AC-1.1 — done when: header tests pass.
- [ ] **T5.** e2e: empty list → two orders newest first with statuses → click opens the order; signed out → sign in →
  back to `/orders` — covers AC-1.1, 1.2, 1.3, 1.5 — done when: green in CI.
