import { expect, test } from '@playwright/test';
import { execSync } from 'node:child_process';

const shots = process.env.SHOTS_DIR;
const snap = async (page: import('@playwright/test').Page, name: string, project: string) => {
  if (shots) await page.screenshot({ path: `${shots}/${project}-${name}.png` });
};

function newInvite(): string {
  const out = execSync('pnpm --filter api -s invite 1', { encoding: 'utf8' });
  // The script may print other lines (e.g. dotenv notices); pick the link itself.
  const link = /https?:\/\/\S+\/invite\/[\w-]+/.exec(out)?.[0];
  if (!link) throw new Error(`Invite script printed no link:\n${out}`);
  return new URL(link).pathname;
}

test('invite → onboarding → reading → history', async ({ page }, info) => {
  const p = info.project.name;
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await snap(page, '01-login', p);

  await page.goto('/invite/not-a-real-token');
  await expect(page.getByText('Запрошення згасло')).toBeVisible();

  await page.goto(newInvite());
  await page.waitForLoadState('networkidle'); // don't type before React hydrates
  await page.getByLabel('Як до вас звертатися').fill('Олена');
  await page.getByLabel('Email').fill(`e2e-${Date.now()}-${p}@test.dev`);
  await page.getByLabel(/Пароль/).fill('moonlight123');
  await snap(page, '02-invite', p);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Створити акаунт' }).click();

  // First visit: the rules, then the optional profile step
  await expect(page.getByRole('heading', { name: 'Як питати карти' })).toBeVisible();
  await page.waitForTimeout(900);
  await snap(page, '03-rules', p);
  // One rule at a time: turn the card over, read it, put it away.
  for (let i = 1; i <= 5; i++) {
    await page.getByRole('button', { name: `Перегорнути карту ${i} з 5` }).click();
    if (i === 1) await expect(page.getByRole('heading', { name: 'Питайте «як», а не «чи»' })).toBeVisible();
    if (i === 2) await snap(page, '03b-rule', p);
    await page.getByRole('button', { name: i < 5 ? 'Зрозуміло, далі' : 'До карт' }).click();
  }
  await page.getByLabel('День').selectOption('2');
  await page.getByLabel('Місяць').selectOption('8');
  await page.getByLabel('Рік').fill('1993');
  await expect(page.getByText('Ваш знак:')).toContainText('Лев');
  await expect(page.getByText('Ваша карта народження')).toBeVisible();
  await expect(page.getByText('Ієрофант')).toBeVisible();
  await snap(page, '04-profile', p);
  await page.getByRole('button', { name: 'Зберегти' }).click();

  await expect(page.getByRole('heading', { name: 'Вітаю, Олена' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.waitForTimeout(500);
  await snap(page, '05-home', p);

  await page.getByLabel('Ваше питання').fill('Що мені варто знати про мій новий проєкт?');
  await page.getByRole('radio', { name: '5 карт' }).click();
  await page.getByRole('radio', { name: '3 місяці' }).click();
  await page.getByLabel('Ваше питання').press('Enter');

  await page.waitForTimeout(1200);
  await snap(page, '06-shuffle', p);
  await expect(page).toHaveURL(/\/reading\//);
  await page.waitForTimeout(2200);
  await snap(page, '07-dealing', p);
  await expect(page.getByText('Відповідь карт')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Нове питання' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Як карти пов’язані')).toBeVisible();
  await expect(page.getByText('Ваш період · 3 місяці')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ваш крок' })).toBeVisible();
  await snap(page, '08-reading', p);
  await page.screenshot({ path: shots ? `${shots}/${p}-09-reading-full.png` : undefined, fullPage: true });

  // Saved in history and can be reopened
  const url = page.url();
  await page.getByRole('button', { name: 'Нове питання' }).click();
  await expect(page.getByLabel('Ваше питання')).toBeVisible();
  await page.goto(url);
  await expect(page.getByText('Відповідь карт')).toBeVisible();
  await expect(page.getByRole('heading', { name: '«Що мені варто знати про мій новий проєкт?»' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ваш крок' })).toBeVisible();
  await expect(page.getByText('Ваш період · 3 місяці')).toBeVisible();
});
