import { expect, Page, test } from '@playwright/test';

/** 004-checkout T6 — AC-1.1, 1.2, 2.1, 2.2, 2.3, 2.5 through the real saga (orders → payments → orders). */

const password = 'correct-horse';
const newEmail = (name: string) =>
  `e2e-${name}-${Date.now()}-${test.info().workerIndex}@example.com`;

const cartLink = (page: Page) => page.getByRole('banner').getByRole('link', { name: /^Cart/ });
const summary = (page: Page) => page.getByRole('region', { name: 'Order summary' });
const status = (page: Page) =>
  page.getByRole('status').filter({ has: page.locator('app-status-badge') });
const items = (page: Page) => page.getByRole('list', { name: 'Items' });

async function signUp(page: Page, email: string): Promise<void> {
  await page.goto('/sign-up');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('banner')).toContainText(email);
}

/** Ends on /cart. Navigates in the app, not with goto: a reload right after the click could beat the cart's save. */
async function addToCart(page: Page, name: string, quantity = 1): Promise<void> {
  await page.goto('/');
  await page.getByRole('article', { name }).getByRole('button', { name: 'Add to cart' }).click();
  await cartLink(page).click();
  await expect(page).toHaveURL('/cart');
  const stepper = page.getByRole('group', { name: `Quantity, ${name}` });
  for (let i = 1; i < quantity; i++) {
    await stepper.getByRole('button', { name: 'Increase quantity' }).click();
  }
  await expect(stepper).toContainText(String(quantity));
}

async function placeOrder(page: Page): Promise<void> {
  await summary(page).getByRole('button', { name: 'Place order' }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
}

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
  await page.getByRole('banner').getByRole('button', { name: 'Sign out' }).click();
  // Wait for the logout answer: a reload before it would still send the session cookie.
  await expect(page.getByRole('banner').getByRole('link', { name: 'Sign in' })).toBeVisible();

  await addToCart(page, 'Gift Card $25');
  await summary(page).getByRole('button', { name: 'Place order' }).click();

  await expect(page).toHaveURL('/sign-in?returnUrl=%2Fcart');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL('/cart');
  await expect(cartLink(page)).toHaveAccessibleName('Cart, 1 item');
  await expect(summary(page)).toContainText('$25.00');
});
