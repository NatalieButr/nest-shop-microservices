import { expect, Page, test } from '@playwright/test';

/** 002-catalog T6 — AC-1.1, AC-1.3, AC-2.1, AC-2.2 in a real browser, with the catalog from the orders migration. */

const products = (page: Page) => page.getByRole('list', { name: 'Products' }).getByRole('listitem');

test('shows every product with category, name, description and price (AC-1.1)', async ({
  page,
}) => {
  await page.goto('/');

  await expect(products(page)).toHaveCount(8);
  const iconPack = page.getByRole('article', { name: 'Linea Icon Pack' });
  await expect(iconPack).toContainText('License');
  await expect(iconPack).toContainText('1,200 line icons in SVG, personal licence');
  await expect(iconPack).toContainText('$4.99');
  await expect(
    page.getByRole('article', { name: 'Architecture Workshop — full day' }),
  ).toContainText('$1,000.00');
});

for (const [width, columns] of [
  [1280, 3],
  [800, 2],
  [375, 1],
] as const) {
  test(`shows ${columns} column(s) at ${width}px (AC-1.3)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(products(page)).toHaveCount(8);

    // Columns = cards whose top edge is on the first row.
    const tops = await products(page).evaluateAll((items) =>
      items.map((item) => Math.round(item.getBoundingClientRect().top)),
    );
    expect(tops.filter((top) => top === tops[0])).toHaveLength(columns);
    // Nothing sticks out sideways (the header included).
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}

test('adds a product to the cart; its card then links to the cart (AC-2.1, AC-2.2)', async ({
  page,
}) => {
  await page.goto('/');
  const cart = page.getByRole('banner').getByRole('link', { name: /^Cart/ });
  await expect(cart).toHaveAccessibleName('Cart, empty');

  const iconPack = page.getByRole('article', { name: 'Linea Icon Pack' });
  await iconPack.getByRole('button', { name: 'Add to cart' }).click();

  await expect(cart).toHaveAccessibleName('Cart, 1 item');
  await expect(iconPack.getByRole('link', { name: 'In cart' })).toHaveAttribute('href', '/cart');
  await expect(iconPack.getByRole('button', { name: 'Add to cart' })).toHaveCount(0);

  const giftCard = page.getByRole('article', { name: 'Gift Card $25' });
  await giftCard.getByRole('button', { name: 'Add to cart' }).click();
  await expect(cart).toHaveAccessibleName('Cart, 2 items');
});
