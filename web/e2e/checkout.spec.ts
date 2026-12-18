import { expect, Page, test } from '@playwright/test';
import {
  addToCart,
  cartLink,
  newEmail,
  orderStatus as status,
  placeOrder,
  signIn,
  signOut,
  signUp,
  summary,
} from './shop';

/** 004-checkout T6 — AC-1.1, 1.2, 2.1, 2.2, 2.3, 2.5 through the real saga (orders → payments → orders). */

const items = (page: Page) => page.getByRole('list', { name: 'Items' });

test('places the order and shows it paid (AC-1.2, 2.1, 2.2)', async ({ page }) => {
  await signUp(page, newEmail('paid'));
  await addToCart(page, 'Linea Icon Pack', 2);
  await placeOrder(page);

  // AC-2.1: the page polls until the saga is done, no reload.
  await expect(status(page)).toHaveText('Paid');
  await expect(page.getByRole('heading', { level: 1, name: /^Order #[0-9A-F]{8}$/ })).toBeFocused();
  await expect(items(page)).toContainText('Linea Icon Pack');
  await expect(items(page)).toContainText('2 × $4.99');
  await expect(page.locator('app-order-items .total')).toContainText('$9.98');

  // AC-1.2: the cart is emptied.
  await expect(cartLink(page)).toHaveAccessibleName('Cart, empty');
});

test('shows the cancelled order with the decline reason (AC-2.3)', async ({ page }) => {
  await signUp(page, newEmail('declined'));
  // $2,000 > PAYMENT_DECLINE_ABOVE_CENTS ($1,000): the mock provider declines it.
  await addToCart(page, 'Architecture Workshop — full day', 2);
  await placeOrder(page);

  await expect(status(page)).toHaveText('Cancelled');
  await expect(page.getByRole('alert')).toContainText('Card declined: amount exceeds limit');
  await expect(items(page)).toContainText('2 × $1,000.00');
});

test('says "Order not found" for an order that does not exist (AC-2.5)', async ({ page }) => {
  await signUp(page, newEmail('not-found'));
  await page.goto(`/orders/${crypto.randomUUID()}`);

  await expect(page.getByRole('heading', { level: 1, name: 'Order not found' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Browse the catalog' })).toBeVisible();
});

test('a signed-out customer signs in and comes back to the same cart (AC-1.1)', async ({
  page,
}) => {
  const email = newEmail('returning');
  await signUp(page, email);
  await signOut(page);

  await addToCart(page, 'Gift Card $25');
  await summary(page).getByRole('button', { name: 'Place order' }).click();

  await expect(page).toHaveURL('/sign-in?returnUrl=%2Fcart');
  await signIn(page, email);

  await expect(page).toHaveURL('/cart');
  await expect(cartLink(page)).toHaveAccessibleName('Cart, 1 item');
  await expect(summary(page)).toContainText('$25.00');
});
