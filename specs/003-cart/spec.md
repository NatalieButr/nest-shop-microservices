# 003 — Cart

- **Status:** Draft
- **Depends on:** 002-catalog (product data), 004-checkout ("Place order")
- **Design:** [`design/web.pen`](../../design/web.pen), page "Cart": `Cart` (quantity at max on the first line, at min on the second), `Cart — empty`

## Goal

A visitor collects products before buying. The cart lives in the browser only (see 000-product).

## User stories

- **US-1.** As a visitor, I want to see what is in my cart and the total, so that I know what I will pay.
- **US-2.** As a visitor, I want to change quantities or remove products, so that I buy exactly what I need.
- **US-3.** As a visitor, I want my cart to survive a page reload and signing in, so that I don't lose it.

## Acceptance criteria

### US-1 View

- **AC-1.1** Given products in the cart, when I open `/cart`, then I see each line (name, category, unit price,
  quantity, line total) and the order total.
- **AC-1.2** Given an empty cart, then I see "Your cart is empty" and a link to the catalog.
- **AC-1.3** Prices and names always come from the current catalog; the cart stores only product ids and quantities.
  A product no longer in the catalog is removed from the cart.

### US-2 Change

- **AC-2.1** Given a cart line, when I press + or −, then the quantity changes within 1–10 and totals update at once.
- **AC-2.2** Given a cart line, when I click "Remove", then the line disappears and totals update.

### US-3 Keep

- **AC-3.1** Given products in the cart, when I reload the page or sign in, then the cart is unchanged.
- **AC-3.2** When I sign out, the cart is emptied (shared devices).

## States to design

| Screen | States |
|---|---|
| Cart | empty, with lines, quantity at min / max |
| Header cart button | 0, N items |

## API

None directly: uses the catalog already loaded by 002 (`GET /api/products`).

## Out of scope

- Server-side cart, cart shared between devices, discounts, taxes.

## Open questions

- None.
