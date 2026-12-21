# Nest Shop — design system

- **Status:** Draft
- **Source of truth:** this file. The Pencil file uses the same token names as variables,
  the Angular app uses them as CSS custom properties (`--color-accent`, `--space-4`, ...).

## Idea

A calm, precise shop for digital goods. White space, one blue accent, sharp type, no photos.
Two things carry the personality:

1. **Category covers** instead of product photos: a tinted block with a large category icon
   (see "Category covers").
2. **The order status** is the hero of the product (the async payment the backend is built around):
   statuses get their own colours, a badge and a small timeline; order ids and money are set in a
   monospace font, like data.

No dark mode in the MVP (tokens are named by role, so adding it later is a new value set, not a refactor).

## Colour

Role-based names. All text pairs meet WCAG 2.2 AA (4.5:1 for body text, 3:1 for large text and UI parts).

### Neutrals and accent

| Token | Value | Use |
|---|---|---|
| `color-bg` | `#FFFFFF` | Page background |
| `color-surface` | `#F5F6F8` | Panels, inputs on hover, cart summary |
| `color-border` | `#E3E5EA` | Dividers, card and input borders |
| `color-border-strong` | `#8A909C` | Input border (3:1 on white, required for form controls) |
| `color-text` | `#14161B` | Main text, headings |
| `color-text-muted` | `#5B6170` | Secondary text, descriptions, hints |
| `color-accent` | `#2F5BEA` | Primary buttons, links, focus ring |
| `color-accent-hover` | `#2448C2` | Primary button hover |
| `color-accent-soft` | `#E8EEFD` | Selected / highlighted backgrounds |
| `color-on-accent` | `#FFFFFF` | Text on the accent |

### Feedback and order status

| Token | Text / icon | Background | Use |
|---|---|---|---|
| `color-pending` | `#8A5A00` | `#FFF4DB` | `PENDING` — payment in progress |
| `color-success` | `#136C3A` | `#E3F5EA` | `PAID`, success messages |
| `color-danger` | `#B42318` | `#FDECEA` | `CANCELLED`, errors, field errors |
| `color-info` | `#2448C2` | `#E8EEFD` | Neutral notices ("Your session has expired") |

Background tokens are `color-<name>-soft` (`color-pending-soft`, ...).
Status is never shown by colour alone: the badge always has a label and an icon.

### Category covers

One tint and one strong colour per `ProductCategory`. These are the only "extra" colours, used only on covers and category chips.

| Category | Icon (Lucide) | Strong | Soft |
|---|---|---|---|
| `GIFT_CARD` | `gift` | `#C2255C` | `#FCE7EF` |
| `COURSE` | `graduation-cap` | `#0F766E` | `#DDF3F0` |
| `LICENSE` | `key-round` | `#6D28D9` | `#EEE7FB` |
| `TICKET` | `ticket` | `#B53D0B` | `#FDEBDD` |

Tokens: `color-cat-gift-card`, `color-cat-gift-card-soft`, ... `color-cat-ticket-soft`.

## Typography

| Token | Font | Use |
|---|---|---|
| `font-heading` | Space Grotesk (500, 600) | Headings, prices on cards, logo wordmark |
| `font-body` | Inter (400, 500, 600) | Everything else |
| `font-mono` | JetBrains Mono (400, 500) | Order ids, amounts in order details, technical values |

| Style | Size / line height | Weight | Font |
|---|---|---|---|
| `display` | 40 / 1.1 (mobile 32) | 600 | heading |
| `h1` | 32 / 1.2 (mobile 26) | 600 | heading |
| `h2` | 24 / 1.25 | 600 | heading |
| `h3` | 18 / 1.3 | 600 | heading |
| `body` | 16 / 1.5 | 400 | body |
| `body-strong` | 16 / 1.5 | 600 | body |
| `small` | 14 / 1.45 | 400 | body |
| `caption` | 12 / 1.4, letter-spacing 0.04em, uppercase | 600 | body |
| `mono` | 14 / 1.45, tabular figures | 500 | mono |

Body text is never below 14 px; inputs are 16 px (iOS does not zoom on focus).

## Spacing, size, shape

- **Spacing** (4 px base): `space-1` 4, `space-2` 8, `space-3` 12, `space-4` 16, `space-6` 24, `space-8` 32,
  `space-12` 48, `space-16` 64.
- **Radius:** `radius-sm` 6 (buttons, inputs), `radius-md` 12 (cards, panels, covers), `radius-full` 999 (badges, chips).
- **Borders:** 1 px `color-border`; inputs 1 px `color-border-strong`.
- **Shadow:** one only, `shadow-raised` `0 4px 16px rgba(20, 22, 27, 0.08)` for the cart drawer and menus.
  Cards are flat with a border.
- **Focus:** 2 px `color-accent` outline with 2 px offset on every interactive element (`:focus-visible`).
- **Touch targets:** at least 44 × 44 px (buttons are 44 px high; icon buttons 44 × 44).
- **Motion:** 150 ms ease-out for hover/press, 250 ms for the status change; none with `prefers-reduced-motion`.

## Layout

| Breakpoint | Width | Page padding | Catalog columns |
|---|---|---|---|
| mobile | < 640 | 16 | 1 |
| tablet | 640–1023 | 24 | 2 |
| desktop | ≥ 1024 | 32 | 3 (max content width 1200) |

Forms (sign in, sign up) are a single centred column, max width 400.

## Components

| Component | Variants / states | Notes |
|---|---|---|
| **Button** | primary, secondary (outline), ghost; default, hover, focus, disabled, loading | Loading keeps the width and shows a spinner + label (AC-1.5) |
| **Text field** | default, focus, filled, error, disabled | Label above, hint or error below; error text has an icon and is linked with `aria-describedby`; a password field may have a show / hide button (eye icon, `aria-pressed`) |
| **Password field** | as text field + show/hide toggle | Used twice on sign-up (password, confirm) |
| **Alert** | info, success, danger | Form-level messages: wrong credentials, email taken, session expired, server error |
| **Header** | signed out, signed in; cart count | Logo, "Catalog", "My orders", cart button with count, account |
| **Product card** | default, hover, in cart | Category cover (16:10), category chip, name, description, price, "Add to cart" |
| **Category chip** | one per category | Soft background, strong text, icon |
| **Status badge** | pending (animated dot), paid, cancelled | Pill with icon and label |
| **Order timeline** | created → paying → paid / cancelled | Shows the saga step by step on the order page |
| **Quantity stepper** | default, min, max | − / value / +, used in the cart |
| **Empty state** | cart, orders | Icon, one line, one action |

Icons: Lucide, 20 px in controls, 16 px inline, stroke 1.75.

## Voice

Short and plain, sentence case ("Sign in", not "SIGN IN" or "Log In"). Errors say what happened and what to do:
"Wrong email or password", "Passwords do not match", "Your session has expired. Sign in again."
