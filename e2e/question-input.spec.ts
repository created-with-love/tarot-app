import { expect, test } from '@playwright/test';

// The question box grows with the text. The screen around it must stay put:
// a vertically centred layout used to shift everything half a line per new line.
test('typing a long question does not move the page', async ({ page }, info) => {
  const email = `grow-${Date.now()}-${info.project.name}@test.dev`;
  await page.goto('/login');
  const res = await page.request.post('/api/auth/register', { data: { email, password: 'starlight123', name: 'Ліна' } });
  expect(res.ok()).toBeTruthy();
  await page.goto('/');
  await page.getByRole('button', { name: 'Зрозуміло' }).click();
  await page.getByRole('button', { name: 'Пропустити' }).click();

  const heading = page.getByRole('heading', { name: 'Вітаю, Ліна' });
  const input = page.getByLabel('Ваше питання');
  await expect(heading).toBeVisible();
  const top = async () => (await heading.boundingBox())!.y;
  const height = async () => (await input.boundingBox())!.height;

  const before = { top: await top(), height: await height() };
  await input.fill('Чи варто мені змінити роботу цього року і переїхати в інше місто, якщо я боюся втратити друзів? '.repeat(4));
  expect(await height()).toBeGreaterThan(before.height + 40); // the box did grow…
  expect(Math.abs((await top()) - before.top)).toBeLessThanOrEqual(1); // …and the heading stayed where it was
});
