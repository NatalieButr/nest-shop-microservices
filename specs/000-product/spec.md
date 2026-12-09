# 000 — Nest Shop web: product spec

- **Status:** Draft
- **Owner:** Natalie

## Goal

A mini web shop on top of the existing microservices backend (built earlier to show work with
microservices). Visitors browse a catalog of digital products, add them to a cart and buy them.

The point of the frontend is to make the backend visible: after checkout the user watches the
order go from `PENDING` to `PAID` or `CANCELLED` while payment happens asynchronously behind the scenes.

## Users

- **Visitor** (not signed in): browses the catalog and fills the cart.
- **Customer** (signed in): everything a visitor can do, plus checkout and their own orders.

Only signed-in users can pay for an order.

## Core journey

1. Browse the catalog.
2. Add products to the cart.
3. Check out: if the user is not signed in, they sign up or sign in first and then continue with the same cart.
4. The order is created as `PENDING`; the page shows it turning `PAID` (or `CANCELLED` if the payment is declined) without a reload.
5. The order appears in the personal account.

## MVP features

Numbered in build order; each becomes a folder in `specs/`.

| # | Feature | Notes |
|---|---|---|
| 001 | Auth | Sign up, sign in, sign out |
| 002 | Catalog | List of products |
| 003 | Cart | Products the user has added; kept in the browser |
| 004 | Checkout and payment status | Place the order, then a page that follows its status until `PAID` / `CANCELLED` |
| 005 | Personal account | List of the user's orders |

## Non-goals

- A separate product page (the backend has no endpoint for a single product).
- Buying without an account (guest checkout).
- A payment form: the payment provider is a mock that charges automatically
  (and declines amounts above $1,000).
- A cart shared between devices: the cart lives in the browser only.
- Password reset, email confirmation, profile editing.
- Admin panel, product management, i18n.

## Constraints

- Backend: the existing API gateway (`/api`), JWT access token (1 hour, no refresh token yet).
- Order payment is asynchronous: a new order is `PENDING` and becomes `PAID` or `CANCELLED` later.
- Money comes as integer minor units (cents); the UI formats it.
- Catalog: digital products (gift cards, courses, licenses, tickets) without photos; cards use a
  cover made of a category icon, colour and typography.
- Design: Pencil. Frontend: Angular.
- Supported browsers: modern browsers only (latest Chrome, Firefox, Safari, Edge).
- Responsive design (mobile and desktop).
- Accessibility: WCAG 2.2 level AA.
- Session: the access token lives in an `httpOnly`, `Secure`, `SameSite=Strict` cookie set by the gateway;
  frontend code never sees the token. Requires backend changes (see 001-auth).

## Success criteria

- A new user can register, buy something and see the order become `PAID` without reloading the page.
- A declined payment is shown clearly as `CANCELLED` with the reason.
- An e2e test of the core journey runs in CI.

## Catalog

Eight digital products in four categories. Prices in cents. The mock provider declines amounts
strictly above `PAYMENT_DECLINE_ABOVE_CENTS` (100000), so exactly $1,000.00 is still paid.

| # | Name | Category | Short description | Price (cents) | Payment |
|---|---|---|---|---|---|
| 1 | Linea Icon Pack | `LICENSE` | 1,200 line icons in SVG, personal licence | 499 | paid (cheapest) |
| 2 | Gift Card $25 | `GIFT_CARD` | Store credit, delivered by email | 2500 | paid |
| 3 | Angular from Zero to Signals | `COURSE` | Self-paced video course, 6 hours | 3900 | paid |
| 4 | NestJS Microservices in Practice | `COURSE` | Video course with a RabbitMQ project, 9 hours | 4900 | paid |
| 5 | Gift Card $100 | `GIFT_CARD` | Store credit, delivered by email | 10000 | paid |
| 6 | Frontend Live 2027 — online pass | `TICKET` | Two days of talks, recordings included | 12900 | paid |
| 7 | Architecture Workshop — full day | `TICKET` | In-person workshop, Warsaw | 100000 | paid (boundary) |
| 8 | Design System Kit — team licence | `LICENSE` | Components and tokens, 50 seats, 1 year | 149900 | declined |

Products 1 and 8 drive the e2e happy path and the declined path; product 7 checks the boundary.

## Open questions

- None.
