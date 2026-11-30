import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  // In CI the dev server compiles each route on first visit, which can take well over 5 s.
  expect: { timeout: process.env.CI ? 20_000 : 5_000 },
  // The UI language comes from Accept-Language on the first visit; the specs are written for Ukrainian.
  use: { baseURL: 'http://localhost:3000', trace: 'retain-on-failure', locale: 'uk-UA' },
  webServer: { command: 'pnpm dev', url: 'http://localhost:3000/login', reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 860 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
});
