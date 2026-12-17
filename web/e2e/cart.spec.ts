import { expect, Page, test } from '@playwright/test';

/** 003-cart T5 — AC-1.1, AC-1.2, AC-2.1, AC-2.2, AC-3.1, AC-3.2 in a real browser, cart in localStorage. */

const cartLink = (page: Page) => page.getByRole('banner').getByRole('link', { name: /^Cart/ });
const line = (page: Page, name: string) =>
  page
    .getByRole('list', { name: 'Cart items' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name }) });
const summary = (page: Page) => page.getByRole('region', { name: 'Order summary' });

async function addToCart(page: Page, name: string): Promise<void> {
  await page.getByRole('article', { name }).getByRole('button', { name: 'Add to cart' }).click();
}

test('changes quantities, removes a line and keeps the cart on reload (AC-1.1, 2.1, 2.2, 3.1)', async ({
  page,
}) => {
  await page.goto('/');
  await addToCart(page, 'Linea Icon Pack');
  await addToCart(page, 'Gift Card $25');
  await cartLink(page).click();
  await expect(page).toHaveURL('/cart');

  // AC-1.1
  const iconPack = line(page, 'Linea Icon Pack');
  await expect(iconPack).toContainText('License · $4.99 each');
  await expect(iconPack).toContainText('$4.99');
  await expect(summary(page)).toContainText('$29.99');

  // AC-2.1: + / −, totals update at once, bounds 1..10.
  const stepper = iconPack.getByRole('group', { name: 'Quantity, Linea Icon Pack' });
  await stepper.getByRole('button', { name: 'Increase quantity' }).click();
  await stepper.getByRole('button', { name: 'Increase quantity' }).click();
  await expect(stepper).toContainText('3');
  await expect(iconPack).toContainText('$14.97');
  await expect(summary(page)).toContainText('$39.97');
  await expect(cartLink(page)).toHaveAccessibleName('Cart, 4 items');

  await stepper.getByRole('button', { name: 'Decrease quantity' }).click();
  await expect(stepper).toContainText('2');
  await expect(summary(page)).toContainText('$34.98');

  const decrease = line(page, 'Gift Card $25').getByRole('button', { name: 'Decrease quantity' });
  await expect(decrease).toHaveAttribute('aria-disabled', 'true');
  // Playwright refuses aria-disabled buttons; the point here is that a click at the bound does nothing.
  await decrease.click({ force: true });
  await expect(line(page, 'Gift Card $25').getByRole('group')).toContainText('1');

  // AC-3.1: a reload keeps lines and quantities.
  await page.reload();
  await expect(line(page, 'Linea Icon Pack').getByRole('group')).toContainText('2');
  await expect(summary(page)).toContainText('$34.98');

  // AC-2.2
  await page.getByRole('button', { name: 'Remove Gift Card $25' }).click();
  await expect(line(page, 'Gift Card $25')).toHaveCount(0);
  await expect(summary(page)).toContainText('$9.98');
  await expect(page.getByRole('heading', { level: 1, name: 'Your cart' })).toBeFocused();

  // AC-1.2: removing the last line shows the empty state.
  await page.getByRole('button', { name: 'Remove Linea Icon Pack' }).click();
  await expect(page.getByRole('heading', { name: 'Your cart is empty' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Browse the catalog' })).toHaveAttribute('href', '/');
  await expect(cartLink(page)).toHaveAccessibleName('Cart, empty');
});

test('keeps the cart through sign up and empties it on sign out (AC-3.1, AC-3.2)', async ({
  page,
}) => {
  const email = `e2e-cart-${Date.now()}-${test.info().workerIndex}@example.com`;
  const password = 'correct-horse';

  await page.goto('/');
  await addToCart(page, 'Linea Icon Pack');

  await page.goto('/sign-up');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('banner')).toContainText(email);

  await expect(cartLink(page)).toHaveAccessibleName('Cart, 1 item');
  await cartLink(page).click();
  await expect(line(page, 'Linea Icon Pack')).toBeVisible();

  await page.getByRole('banner').getByRole('button', { name: 'Sign out' }).click();
  await expect(cartLink(page)).toHaveAccessibleName('Cart, empty');
  await page.goto('/cart');
  await expect(page.getByRole('heading', { name: 'Your cart is empty' })).toBeVisible();
});
