import { expect, test } from '@playwright/test';

test('a guest gets one reading without an account, and signing up keeps it', async ({ page }, info) => {
  await page.goto('/login');
  await page.waitForLoadState('networkidle'); // don't click before React hydrates
  await page.getByRole('button', { name: 'Спробувати одне гадання без реєстрації' }).click();

  // The rules on the first visit, like for a new account; the profile step can be skipped.
  await expect(page.getByRole('heading', { name: 'Як питати карти' })).toBeVisible();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Зрозуміло' }).click();
  await page.getByRole('button', { name: 'Пропустити' }).click();
  await expect(page.getByText('Гостьове гадання: одне, без реєстрації')).toBeVisible();

  const question = `Що принесе мені ця зима? (${info.project.name})`;
  await page.getByLabel('Ваше питання').fill(question);
  await page.getByLabel('Ваше питання').press('Enter');
  await expect(page).toHaveURL(/\/reading\//);
  await expect(page.getByText('Відповідь карт')).toBeVisible({ timeout: 20_000 });
  const readingUrl = page.url();

  // Instead of follow-ups and sharing: what an account adds.
  await expect(page.getByRole('heading', { name: 'Карти сказали своє. Що далі?' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Уточнити' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Зберегти гадання' }).click();
  await expect(page).toHaveURL(/\/register\?from=guest$/);
  // Set in an effect, so once it shows the page has hydrated (networkidle can hang on the Google script here).
  await expect(page.getByText('Створіть акаунт — і ваше гостьове гадання збережеться')).toBeVisible();
  await page.getByLabel('Як до вас звертатися').fill('Гість');
  await page.getByLabel('Email').fill(`e2e-guest-${Date.now()}-${info.project.name}@test.dev`);
  await page.getByLabel(/Пароль/).fill('moonlight123');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Створити акаунт' }).click();
  await expect(page).not.toHaveURL(/\/register/);

  // The guest reading is now the member's: it opens with its answer, without the guest call to action.
  await page.goto(readingUrl);
  await expect(page.getByRole('heading', { name: `«${question}»` })).toBeVisible();
  await expect(page.getByText('Відповідь карт')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Карти сказали своє. Що далі?' })).toHaveCount(0);
});
