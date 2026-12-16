import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'tests/report', open: 'never' }],
  ],
  outputDir: 'tests/results',
  globalSetup: './tests/global-setup.ts',
  projects: [
    {
      name: 'mock',
      grepInvert: /@real/,
      testIgnore: /packaged.*\.spec\.ts/,
    },
    {
      name: 'real',
      grep: /@real/,
      timeout: 600_000,
      testIgnore: /packaged.*\.spec\.ts/,
    },
    {
      name: 'packaged',
      testMatch: /packaged.*\.spec\.ts/,
      timeout: 900_000,
    },
    {
      // Task 3C screenshot baseline: fixed viewports + fixed databases.
      // Run with `SHOT_PHASE=before|after pnpm exec playwright test --project=screenshots`.
      name: 'screenshots',
      testDir: './tests',
      testMatch: /screenshots\.spec\.ts$/,
      timeout: 600_000,
    },
  ],
});
