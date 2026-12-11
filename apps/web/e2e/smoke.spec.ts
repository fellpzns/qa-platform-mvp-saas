import { expect, test } from '@playwright/test';

test('home page renders the product name', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'QA Platform' })).toBeVisible();
  const background = await page
    .locator('body')
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(background).toBe('rgb(2, 6, 23)');
});
