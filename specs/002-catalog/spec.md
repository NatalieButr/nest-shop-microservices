# 002 — Catalog

- **Status:** Draft
- **Depends on:** `GET /api/products`, 003-cart ("Add to cart")
- **Design:** [`design/web.pen`](../../design/web.pen), page "Catalog": `Catalog` (first card "In cart"), `Catalog — loading`, `Catalog — error`, `Catalog — mobile`

## Goal

Anyone can see what the shop sells and add products to the cart, without an account.

## User stories

- **US-1.** As a visitor, I want to see all products with price and a short description, so that I can choose what to buy.
- **US-2.** As a visitor, I want to add a product to the cart from the list, so that I can buy it later.

## Acceptance criteria

### US-1 Browse

- **AC-1.1** Given I open `/`, then I see every product as a card: category cover, category, name,
  description and price formatted from cents (`$4.99`).
- **AC-1.2** While the products are loading, I see placeholder cards; if loading fails, I see
  "Could not load products" and a "Try again" button.
- **AC-1.3** The list is readable on mobile (1 column), tablet (2) and desktop (3).

### US-2 Add to cart

- **AC-2.1** Given a product card, when I click "Add to cart", then the product is in the cart with quantity 1
  and the cart count in the header goes up.
- **AC-2.2** Given the product is already in the cart, then the card shows "In cart" with a link to the cart
  instead of adding it again.

## States to design

| Screen | States |
|---|---|
| Catalog | loading (skeleton cards), list, error |
| Product card | default, hover/focus, in cart |

## API

| Method | Path | Success | Errors |
|---|---|---|---|
| GET | `/api/products` | 200 `[{ id, name, category, description, price }]` | 5xx / network → error state |

## Out of scope

- Product page, search, filters, sorting, pagination (8 products).

## Open questions

- None.
