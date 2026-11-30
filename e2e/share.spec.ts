import { expect, test } from '@playwright/test';

test('share a reading publicly, preview it, then revoke the link', async ({ page, browser }, info) => {
  const shots = process.env.SHOTS_DIR;
  await page.goto('/register');
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Як до вас звертатися').fill('Ірина');
  await page.getByLabel('Email').fill(`share-${Date.now()}-${info.project.name}@test.dev`);
  await page.getByLabel(/Пароль/).fill('moonlight123');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Створити акаунт' }).click();
  await page.getByRole('button', { name: 'Зрозуміло' }).click();
  await page.getByRole('button', { name: 'Пропустити' }).click();

  await page.getByLabel('Ваше питання').fill('Чого мені чекати від нового року?');
  await page.getByRole('radio', { name: '3 карти' }).click();
  await page.getByLabel('Ваше питання').press('Enter');
  await expect(page.getByRole('button', { name: 'Поділитися' })).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: 'Поділитися' }).click();
  await expect(page.getByText('Будь-хто з посиланням побачить')).toBeVisible();
  await page.getByRole('button', { name: 'Створити посилання' }).click();
  const link = await page.getByLabel('Публічне посилання').inputValue();
  expect(link).toMatch(/\/s\/[\w-]+$/);
  if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-share-dialog.png` });

  // A visitor without an account
  const visitor = await browser.newContext();
  const v = await visitor.newPage();
  await v.goto(link);
  await expect(v.getByRole('heading', { name: '«Чого мені чекати від нового року?»' })).toBeVisible();
  await expect(v.getByText('Відповідь карт')).toBeVisible();
  await expect(v.getByText('Ірина')).toHaveCount(0); // owner's name is not exposed
  await expect(v.getByRole('link', { name: 'Отримати своє гадання' })).toBeVisible();
  if (shots) await v.screenshot({ path: `${shots}/${info.project.name}-shared-page.png`, fullPage: true });

  const ogMeta = await v.locator('meta[property="og:image"]').getAttribute('content');
  expect(ogMeta).toContain('/opengraph-image');
  const og = await v.request.get(new URL(ogMeta!, link).pathname);
  expect(og.status()).toBe(200);
  expect(og.headers()['content-type']).toContain('image/png');
  if (shots && info.project.name === 'desktop') {
    const { writeFileSync } = await import('node:fs');
    writeFileSync(`${shots}/og.png`, await og.body());
  }

  // Revoke
  await page.getByRole('button', { name: 'Закрити доступ' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const after = await v.goto(link);
  expect(after?.status()).toBe(404);
  await expect(v.getByText('Цієї сторінки немає в колоді')).toBeVisible();
  await visitor.close();
});
