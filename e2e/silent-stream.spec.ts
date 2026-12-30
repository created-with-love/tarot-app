import { expect, test } from '@playwright/test';
import { skipOnboarding } from './onboarding';

// A proxy can drop the API's side of the stream and leave the browser's side open: no data, no error.
// The reading is finished and saved meanwhile, so the page has to go and get it.
test('a reading appears even if its stream goes silent', async ({ page }, info) => {
  await page.goto('/login');
  const email = `silent-${Date.now()}-${info.project.name}@test.dev`;
  const res = await page.request.post('/api/auth/register', { data: { email, password: 'starlight123', name: 'Ліна' } });
  expect(res.ok()).toBeTruthy();
  await page.addInitScript(() => {
    window.EventSource = class extends EventTarget {
      close() {}
    } as unknown as typeof EventSource;
  });
  await page.clock.install();
  await page.goto('/');
  await skipOnboarding(page);

  await page.getByLabel('Ваше питання').fill('Чи дійде до мене відповідь?');
  await page.getByLabel('Ваше питання').press('Enter');
  await expect(page).toHaveURL(/\/reading\//);
  await expect(page.getByText('Карти промовляють…').first()).toBeVisible({ timeout: 15_000 });

  // The API finishes the reading; the page hears nothing of it.
  const id = new URL(page.url()).pathname.split('/').at(-1);
  await page.request.get(`/api/readings/${id}/stream`);
  await expect(page.getByRole('heading', { name: 'Ваш крок' })).toHaveCount(0);

  await page.clock.runFor(50_000);
  await expect(page.getByRole('heading', { name: 'Ваш крок' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Нове питання' })).toBeVisible();
});
