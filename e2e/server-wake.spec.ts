import { expect, test } from '@playwright/test';

// The API's liveness check is stubbed in the browser, so this needs only the web app.

test('a sleeping server gets a loader that goes away once it answers', async ({ page }) => {
  let healthCalls = 0;
  await page.route('**/api/health', async (route) => {
    healthCalls++;
    // Render's cold start, shortened: the first answers fail, then a slow success.
    if (healthCalls < 3) return route.fulfill({ status: 503, body: 'starting' });
    await new Promise((r) => setTimeout(r, 1_000));
    await route.fulfill({ json: { ok: true } });
  });
  await page.goto('/login');
  const loader = page.getByRole('status').filter({ hasText: 'Пробуджуємо сервер' });
  await expect(loader).toBeVisible();
  await expect(loader).toContainText('безкоштовному хостингу');
  await expect(loader).toBeHidden({ timeout: 15_000 });
  expect(healthCalls).toBe(3);
});

test('an awake server shows no loader at all', async ({ page }) => {
  await page.route('**/api/health', (route) => route.fulfill({ json: { ok: true } }));
  await page.goto('/login');
  await page.waitForTimeout(2_500);
  await expect(page.getByText('Пробуджуємо сервер')).toHaveCount(0);
});

test('the loader is not endless: after 3 minutes it says so, and "Try again" works', async ({ page }) => {
  await page.clock.install();
  let up = false;
  await page.route('**/api/health', (route) => (up ? route.fulfill({ json: { ok: true } }) : route.fulfill({ status: 502, body: '' })));
  await page.goto('/login');
  await expect(page.getByText('Пробуджуємо сервер')).toBeVisible({ timeout: 10_000 });
  await page.clock.runFor(185_000);
  await expect(page.getByRole('alert').filter({ hasText: 'Сервер не відповідає' })).toBeVisible();
  up = true;
  await page.getByRole('button', { name: 'Спробувати ще раз' }).click();
  await page.clock.runFor(3_000);
  await expect(page.getByText('Сервер не відповідає')).toHaveCount(0);
  await expect(page.getByText('Пробуджуємо сервер')).toHaveCount(0);
});
