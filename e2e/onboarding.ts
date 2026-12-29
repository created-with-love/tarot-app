import type { Page } from '@playwright/test';

/** Gets past the first-visit rules and the optional profile step. */
export async function skipOnboarding(page: Page) {
  await page.getByRole('button', { name: 'Пропустити правила' }).click();
  await page.getByRole('button', { name: 'Пропустити', exact: true }).click();
}
