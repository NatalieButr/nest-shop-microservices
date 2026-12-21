# 005 — Personal account: my orders

- **Status:** Draft
- **Depends on:** 001-auth, 004-checkout (order page), `GET /api/orders`
- **Design:** [`design/web.pen`](../../design/web.pen), page "My orders": `My orders`, `My orders — loading`, `My orders — empty`, `My orders — error`

## Goal

A customer sees all their orders and their statuses in one place.

## User stories

- **US-1.** As a customer, I want to see my orders, newest first, so that I can check what I bought and whether it was paid.

## Acceptance criteria

- **AC-1.1** Given I am signed in, when I open `/orders` ("My orders" in the header), then I see my orders newest first:
  short order id, date, number of items, total and a status badge.
- **AC-1.2** When I click an order, then I go to its page `/orders/{id}` (from 004).
- **AC-1.3** Given I have no orders, then I see "No orders yet" and a link to the catalog.
- **AC-1.4** While loading I see a placeholder; on error "Could not load orders" and "Try again".
- **AC-1.5** Given I am signed out, `/orders` sends me to sign in and back (001, AC-4.1).
- **AC-1.6** (added with API pagination) The list shows 20 orders; if there are more, "Show more" appends the next 20 below. If that fails, the loaded orders stay and "Could not load more orders" is shown; "Show more" tries again.

## States to design

| Screen | States |
|---|---|
| My orders | loading, list (mixed statuses), empty, error |

## API

| Method | Path | Success | Errors |
|---|---|---|---|
| GET | `/api/orders` | 200 `[order]` | 401 |

Backend task (Natalie): `GET /orders` must return newest first (`createdAt DESC`); today the order is not defined.

## Out of scope

- Pagination, filters, repeat order, cancelling an order.

## Open questions

- None.
