import { expect, test, type Page } from '@playwright/test';

const shots = process.env.SHOTS_DIR;

async function signUp(page: Page, name: string, labels: { name: RegExp; password: RegExp; submit: string }) {
  await page.goto('/register');
  await page.waitForLoadState('networkidle'); // don't type before React hydrates
  await page.getByLabel(labels.name).fill(name);
  await page.getByLabel('Email').fill(`fu-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@test.dev`);
  await page.getByLabel(labels.password).fill('moonlight123');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: labels.submit }).click();
}

test('ask a follow-up question: one more card with the reading as context', async ({ page }, info) => {
  await signUp(page, 'Марта', { name: /Як до вас звертатися/, password: /Пароль/, submit: 'Створити акаунт' });
  await page.getByRole('button', { name: 'Зрозуміло' }).click();
  await page.getByRole('button', { name: 'Пропустити' }).click();

  await page.getByLabel('Ваше питання').fill('Чи варто мені змінити роботу?');
  await page.getByRole('radio', { name: '3 карти' }).click();
  await page.getByLabel('Ваше питання').press('Enter');
  await expect(page.getByRole('button', { name: 'Нове питання' })).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: /Уточнити/ }).click();
  await page.getByLabel('Уточнююче питання').fill('А коли найкраще це зробити?');
  await page.getByRole('button', { name: 'Витягнути карту' }).click();

  const followUp = page.getByRole('region', { name: 'Уточнення' });
  await expect(followUp.getByRole('heading', { name: '«А коли найкраще це зробити?»' })).toBeVisible();
  await expect(followUp.getByText('Відповідь на уточнення')).toBeVisible({ timeout: 30_000 });
  await expect(followUp.getByText(/Це уточнення до попереднього гадання/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Нове питання' })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-follow-up.png`, fullPage: true });

  // The extra card is new to the table: 4 distinct cards in total.
  const cards = await page.locator('img[src^="/cards/"]').evaluateAll((els) => els.map((e) => e.getAttribute('src')));
  expect(cards).toHaveLength(4);
  expect(new Set(cards).size).toBe(4);

  // Saved: the follow-up is part of the reading after a reload, and history still lists one reading.
  await page.reload();
  await expect(page.getByRole('region', { name: 'Уточнення' }).getByText('Відповідь на уточнення')).toBeVisible();
  if (info.project.name === 'desktop') {
    // (on mobile the history lives in a closed drawer)
    await expect(page.getByRole('navigation', { name: 'Історія гадань' }).getByRole('link')).toHaveCount(1);
  }
});

test.describe('in English', () => {
  test.use({ locale: 'en-GB' });

  test('the interface and the reading follow the browser language; the switch changes it', async ({ page }, info) => {
    await signUp(page, 'Anna', { name: /What should we call you/, password: /Password/, submit: 'Create account' });
    await expect(page.getByRole('heading', { name: 'How to ask the cards' })).toBeVisible();
    await page.getByRole('button', { name: 'Got it' }).click();
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome, Anna' })).toBeVisible();

    await page.getByLabel('Your question').fill('What should I know about my new project?');
    await page.getByRole('radio', { name: '1 card' }).click();
    await page.getByLabel('Your question').press('Enter');
    await expect(page.getByText('The cards’ answer')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/The cards suggest looking at your question/)).toBeVisible({ timeout: 30_000 });
    if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-en-reading.png`, fullPage: true });

    // Switch to Ukrainian in settings: the UI changes, the saved English reading stays English.
    const url = page.url();
    await page.goto('/settings');
    await page.getByRole('main').getByRole('button', { name: 'Українська' }).click();
    await expect(page.getByRole('heading', { name: 'Налаштування' })).toBeVisible();
    await page.goto(url);
    await expect(page.getByRole('button', { name: 'Нове питання' })).toBeVisible();
    await expect(page.getByText('The cards’ answer')).toBeVisible();
  });
});
