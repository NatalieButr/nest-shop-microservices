import { expect, Page, test } from '@playwright/test';

/** Steps shared by the e2e specs (004-checkout, 005-account). Not a spec: Playwright runs *.spec.ts only. */

export const password = 'correct-horse';

/** Unique per test and worker: tests run in parallel against one database. */
export const newEmail = (name: string) =>
  `e2e-${name}-${Date.now()}-${test.info().workerIndex}@example.com`;

export const banner = (page: Page) => page.getByRole('banner');
export const cartLink = (page: Page) => banner(page).getByRole('link', { name: /^Cart/ });
export const summary = (page: Page) => page.getByRole('region', { name: 'Order summary' });
/** The order page's live region with the status badge. */
export const orderStatus = (page: Page) =>
  page.getByRole('status').filter({ has: page.locator('app-status-badge') });

export async function signUp(page: Page, email: string): Promise<void> {
  await page.goto('/sign-up');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(banner(page)).toContainText(email);
}

export async function signOut(page: Page): Promise<void> {
  await banner(page).getByRole('button', { name: 'Sign out' }).click();
  // Wait for the logout answer: a reload before it would still send the session cookie.
  await expect(banner(page).getByRole('link', { name: 'Sign in' })).toBeVisible();
}

/** Fills the sign-in form the guard or the checkout sent us to. */
export async function signIn(page: Page, email: string): Promise<void> {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

/** Ends on /cart. Navigates in the app, not with goto: a reload right after the click could beat the cart's save. */
export async function addToCart(page: Page, name: string, quantity = 1): Promise<void> {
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

/** From /cart; ends on the new order's page. */
export async function placeOrder(page: Page): Promise<void> {
  await summary(page).getByRole('button', { name: 'Place order' }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
}
