import { expect, test } from '@playwright/test';

/** 001-auth T7 — AC-1.1, AC-2.1, AC-2.2, AC-2.3, AC-3.1 in a real browser, through nginx and the whole stack. */
test('sign up → sign out → sign in', async ({ page }) => {
  // Unique per run: the stack keeps its data between runs.
  const email = `e2e-${Date.now()}-${test.info().workerIndex}@example.com`;
  const password = 'correct-horse';
  const banner = page.getByRole('banner');

  await page.goto('/sign-up');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();

  // AC-1.1: signed in right after sign-up, on the catalog.
  await expect(page).toHaveURL('/');
  await expect(banner).toContainText(email);

  // AC-2.3: a reload keeps the session (httpOnly cookie, the app asks /users/me).
  await page.reload();
  await expect(banner).toContainText(email);

  // AC-3.1
  await banner.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/');
  await expect(banner.getByRole('link', { name: 'Sign in' })).toBeVisible();
  await page.reload();
  await expect(banner.getByRole('link', { name: 'Sign in' })).toBeVisible();

  // AC-2.2
  await banner.getByRole('link', { name: 'Sign in' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toContainText('Wrong email or password');

  // AC-2.1
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/');
  await expect(banner).toContainText(email);
});
