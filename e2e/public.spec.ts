import { expect, test } from '@playwright/test';
import { execSync } from 'node:child_process';

const shots = process.env.SHOTS_DIR;
const snap = async (page: import('@playwright/test').Page, name: string, project: string) => {
  if (shots) await page.screenshot({ path: `${shots}/${project}-${name}.png`, fullPage: false });
};

test('open sign-up → limits → own key settings → delete account', async ({ page }, info) => {
  const p = info.project.name;
  const email = `pub-${Date.now()}-${p}@test.dev`;

  // Legal pages are public
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { name: 'Політика конфіденційності' })).toBeVisible();
  await page.goto('/terms');
  await expect(page.getByRole('heading', { name: 'Умови користування' })).toBeVisible();

  // Open registration from the login page
  await page.goto('/login');
  await page.getByRole('link', { name: 'Створити акаунт' }).click();
  await expect(page).toHaveURL(/\/register$/);
  await page.getByLabel('Як до вас звертатися').fill('Марта');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/Пароль/).fill('starlight123');
  await page.getByRole('button', { name: 'Створити акаунт' }).click();
  await expect(page.getByText('Підтвердіть згоду')).toBeVisible();
  await page.getByRole('checkbox').check();
  await snap(page, 'p01-register', p);
  await page.getByRole('button', { name: 'Створити акаунт' }).click();

  await page.getByRole('button', { name: 'Зрозуміло' }).click();
  await page.getByRole('button', { name: 'Пропустити' }).click();
  await expect(page.getByText('Безкоштовних гадань на сьогодні: 3 з 3')).toBeVisible();
  await snap(page, 'p02-home', p);

  // Use up the free readings through the API with parallel requests: the limit holds
  // under a race (exactly 3 pass, the rest get 429), then the UI shows it.
  const statuses = await Promise.all(
    Array.from({ length: 6 }, () =>
      page.request.post('/api/readings', { data: { question: 'Перевірка ліміту?', spreadType: 'ONE' } }).then((r) => r.status()),
    ),
  );
  expect(statuses.filter((s) => s === 201)).toHaveLength(3);
  expect(statuses.filter((s) => s === 429)).toHaveLength(3);
  await page.reload();
  await expect(page.getByText('Безкоштовні гадання на сьогодні закінчились')).toBeVisible();
  await page.getByLabel('Ваше питання').fill('Ще одне питання до карт?');
  await page.getByLabel('Ваше питання').press('Enter');
  await expect(page.getByText(/Безкоштовні гадання на сьогодні закінчились \(3 на добу\)/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Налаштування →' })).toBeVisible();
  await snap(page, 'p03-limit', p);

  // Settings: an invalid key is rejected with a clear message
  await page.getByRole('link', { name: 'Налаштування →' }).click();
  await expect(page.getByRole('heading', { name: 'Налаштування' })).toBeVisible();
  await expect(page.getByRole('radio', { name: /Безкоштовний ключ Аркани/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radio', { name: 'OpenAI (ChatGPT)' }).click();
  await page.getByLabel('API-ключ OpenAI (ChatGPT)').fill('sk-definitely-not-a-real-key');
  await page.getByRole('button', { name: 'Перевірити' }).click();
  await expect(page.getByText('Ключ недійсний або не має доступу')).toBeVisible({ timeout: 20_000 });
  await snap(page, 'p04-settings', p);

  // Delete the account
  await page.getByRole('button', { name: 'Видалити акаунт' }).click();
  const del = page.getByRole('button', { name: 'Видалити назавжди' });
  await expect(del).toBeDisabled();
  await page.getByLabel('Email для підтвердження').fill(email);
  await del.click();
  await expect(page).toHaveURL(/\/login$/);
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Пароль').fill('starlight123');
  await page.getByRole('button', { name: 'Увійти' }).click();
  await expect(page.getByText('Невірний email або пароль')).toBeVisible();
});

test('a saved key can be deleted from the database', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'DB check runs once');
  const email = `key-${Date.now()}@test.dev`;
  const psql = (sql: string) => execSync(`psql -qtA -d tarot -c "${sql.replace(/"/g, '\\"')}"`, { encoding: 'utf8' }).trim();

  await page.goto('/register');
  await page.getByLabel('Як до вас звертатися').fill('Ключник');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/Пароль/).fill('starlight123');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Створити акаунт' }).click();
  await page.getByRole('button', { name: 'Зрозуміло' }).click();
  await page.getByRole('button', { name: 'Пропустити' }).click();

  // Simulate a previously saved, active OpenAI key (no real provider call needed).
  const userId = psql(`SELECT id FROM "User" WHERE email='${email}'`);
  psql(
    `INSERT INTO "ApiKey"(id,"userId",provider,encrypted,last4,model,"updatedAt") VALUES ('k_${Date.now()}','${userId}','OPENAI','v1:x:y:z','abcd','gpt-test',now())`,
  );
  psql(`UPDATE "User" SET "aiProvider"='OPENAI' WHERE id='${userId}'`);

  await page.goto('/settings');
  await expect(page.getByRole('radio', { name: /Мій ключ · OpenAI/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByText('gpt-test · ••••abcd')).toBeVisible();

  page.once('dialog', (d) => {
    expect(d.message()).toContain('остаточно стерто з нашої бази');
    void d.accept();
  });
  await page.getByRole('button', { name: 'Видалити ключ OpenAI (ChatGPT)' }).click();

  await expect(page.getByText('gpt-test · ••••abcd')).toHaveCount(0);
  await expect(page.getByRole('radio', { name: /Безкоштовний ключ Аркани/ })).toHaveAttribute('aria-checked', 'true');
  expect(psql(`SELECT count(*) FROM "ApiKey" WHERE "userId"='${userId}'`)).toBe('0');
  expect(psql(`SELECT coalesce("aiProvider"::text,'none') FROM "User" WHERE id='${userId}'`)).toBe('none');
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/key-deleted.png` });
});
