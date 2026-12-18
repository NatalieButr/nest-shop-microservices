import { expect, Page, test } from '@playwright/test';
import {
  addToCart,
  banner,
  newEmail,
  orderStatus,
  placeOrder,
  signIn,
  signOut,
  signUp,
} from './shop';

/** 005-account T5 — AC-1.1, 1.2, 1.3, 1.5 through the real stack: orders from the saga, newest first from the API. */

const myOrdersLink = (page: Page) => banner(page).getByRole('link', { name: 'My orders' });
const rows = (page: Page) => page.getByRole('list', { name: 'Orders' }).getByRole('link');

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** "Order #3F2A91C4, Dec 17, 2026, 10:05, 2 items, $9.98, Paid"; the browser may put a space before a comma. */
const rowName = (title: string, count: string, total: string, status: string) =>
  new RegExp(
    `^${escape(title)}\\s*,.+,\\s*${escape(count)}\\s*,\\s*${escape(total)}\\s*,\\s*${status}$`,
  );

test('lists my orders newest first with their statuses and opens one (AC-1.1, 1.2, 1.3)', async ({
  page,
}) => {
  await signUp(page, newEmail('my-orders'));

  // AC-1.3: nothing yet.
  await myOrdersLink(page).click();
  await expect(page).toHaveURL('/orders');
  await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Browse the catalog' })).toHaveAttribute('href', '/');

  // The first order is paid; the second, placed after the first is settled, is declined ($2,000 > $1,000).
  await addToCart(page, 'Linea Icon Pack', 2);
  await placeOrder(page);
  await expect(orderStatus(page)).toHaveText('Paid');
  const paidId = await page.getByRole('heading', { level: 1 }).textContent();

  await addToCart(page, 'Architecture Workshop — full day', 2);
  await placeOrder(page);
  await expect(orderStatus(page)).toHaveText('Cancelled');
  const declinedId = await page.getByRole('heading', { level: 1 }).textContent();

  // AC-1.1: newest first, each with its id, item count, total and status.
  await myOrdersLink(page).click();
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).nth(0)).toHaveAccessibleName(
    rowName(declinedId!, '2 items', '$2,000.00', 'Cancelled'),
  );
  await expect(rows(page).nth(1)).toHaveAccessibleName(
    rowName(paidId!, '2 items', '$9.98', 'Paid'),
  );

  // AC-1.2: a row opens its order.
  await rows(page).nth(1).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(paidId!);
  await expect(orderStatus(page)).toHaveText('Paid');
});

test('a signed-out visitor is sent to sign in and comes back to My orders (AC-1.5)', async ({
  page,
}) => {
  const email = newEmail('orders-guard');
  await signUp(page, email);
  await signOut(page);
  await expect(myOrdersLink(page)).toHaveCount(0);

  await page.goto('/orders');
  await expect(page).toHaveURL('/sign-in?returnUrl=%2Forders');
  await signIn(page, email);

  await expect(page).toHaveURL('/orders');
  await expect(page.getByRole('heading', { level: 1, name: 'My orders' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
});
