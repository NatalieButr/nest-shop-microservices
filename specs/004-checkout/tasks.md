# 004 — Checkout and payment status: tasks

- **Plan:** [plan.md](plan.md)

Ordered. Each task is small (one sitting), ends green (lint, tests, build) and refers to the
acceptance criteria it covers.

- [x] **T1.** `CheckoutService`: signed out → `/sign-in?returnUrl=/cart`; `POST /api/orders` from the cart lines,
  clear the cart and go to `/orders/{id}`; `placing` guard; 400 → `unavailable` + catalog reload; 5xx / network → `failed` —
  covers AC-1.1, 1.2, 1.3, 1.4 — done when: unit tests pass.
- [ ] **T2.** "Place order" button in `OrderSummary` (loading; alert for `unavailable` / `failed`) wired in `CartPage`;
  the `/checkout` link goes away — covers AC-1.1, 1.3, 1.4 — done when: component tests pass and it matches
  `Cart — placing order`, `Cart — products unavailable`.
- [ ] **T3.** `OrderTracker`: load, poll every second while `PENDING`, stop at 30 s (`stillProcessing`), refresh,
  not found on 404 / 400, load error, stop on destroy — covers AC-2.1, 2.4, 2.5 — done when: unit tests pass (fake timers).
- [ ] **T4.** `StatusBadge` (`ui/`), `OrderTimeline`, `OrderItems`, `shortOrderId` — covers AC-2.2, 2.3 —
  done when: component tests pass and they match the design.
- [ ] **T5.** `OrderPage` on `/orders/:id` (`authGuard`): pending / paid / cancelled / still processing / not found /
  load error, status announced, focus on `h1` — covers AC-2.1–2.5 — done when: component tests pass and it matches
  the "Checkout & order" frames in the browser.
- [ ] **T6.** e2e: place order → Paid; 2 × workshop → Cancelled with the reason; unknown id → Order not found;
  signed out → sign in → back to the cart — covers AC-1.1, 1.2, 2.1, 2.2, 2.3, 2.5 — done when: green in CI.
