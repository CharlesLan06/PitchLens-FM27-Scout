import { expect, test } from '@playwright/test';
import { launchApp, screenshot } from './helpers';

/**
 * MOCK DATA: seeded demo database with 5 known players and 60 experimental
 * players. Verifies search/filter/pagination and the `#<nation_id>` fallback.
 */
test.describe('[mock] Player database', () => {
  test('search, nation placeholder fallback, age filter and pagination', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-database').click();
      await expect(page.getByTestId('player-row-900001')).toBeVisible();
      await expect(page.getByTestId('pager-label')).toContainText('第 1 / 1 页');

      // Keyword search goes through player.search and server-side pagination.
      await page.getByTestId('player-search-input').fill('Striker');
      await page.getByTestId('apply-filters').click();
      await expect(page.getByTestId('player-row-900002')).toBeVisible();
      await expect(page.getByTestId('player-row-900001')).toHaveCount(0);

      // #<nation_id> is a placeholder fallback, mapped to nation_ids=[999].
      await page.getByTestId('reset-filters').click();
      await page.getByTestId('nation-filter').fill('#999');
      await page.getByTestId('apply-filters').click();
      await expect(page.getByTestId('player-row-900004')).toBeVisible();
      await expect(page.getByTestId('player-row-900004')).toContainText('#999');

      await page.getByTestId('nation-filter').fill('#abc');
      await page.getByTestId('apply-filters').click();
      await expect(page.getByText('国籍占位格式应为 #<nation_id>')).toBeVisible();

      await page.getByTestId('reset-filters').click();
      await page.getByTestId('age-min').fill('26');
      await page.getByTestId('age-max').fill('30');
      await page.getByTestId('apply-filters').click();
      await expect(page.getByTestId('player-row-900001')).toBeVisible();
      await expect(page.getByTestId('player-row-900003')).toBeVisible();
      await expect(page.getByTestId('player-row-900002')).toHaveCount(0);

      // Switch to the 60-player import; the page is remounted and filters clear.
      await page.getByTestId('active-import-select').selectOption('demo-experimental-import');
      await expect(page.getByTestId('age-min')).toHaveValue('');
      await expect(page.getByTestId('player-row-900001')).toHaveCount(0);

      await page.getByTestId('page-size').selectOption('25');
      await expect(page.getByTestId('pager-label')).toContainText('第 1 / 3 页');
      await page.getByTestId('pager-next').click();
      await expect(page.getByTestId('pager-label')).toContainText('第 2 / 3 页');
      await expect(page.locator('[data-testid^="player-row-"]').first()).toBeVisible();

      await page.getByTestId('active-import-select').selectOption('demo-known-import');
      await expect(page.getByTestId('player-search-input')).toHaveValue('');
      await expect(page.getByTestId('pager-label')).toContainText('第 1 / 1 页');
      await page.getByTestId('active-import-select').selectOption('demo-experimental-import');
      await page.getByTestId('page-size').selectOption('25');
      await expect(page.getByTestId('pager-label')).toContainText('第 1 / 3 页');

      await screenshot(page, 'player-database');
    } finally {
      await close();
    }
  });

  test('sorts server-side and hides columns', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-database').click();
      await expect(page.getByTestId('player-row-900001')).toBeVisible();
      const firstRow = page.locator('[data-testid^="player-row-"]').first();
      await expect(firstRow).toContainText('Demo Playmaker');

      await page.getByTestId('sort-ca').click();
      await expect(firstRow).toContainText('Demo Prospect');
      await page.getByTestId('sort-ca').click();
      await expect(firstRow).toContainText('Demo Playmaker');

      await page.locator('summary').filter({ hasText: '列' }).click();
      await page.getByTestId('column-toggle-age').uncheck();
      await expect(page.getByTestId('sort-age')).toHaveCount(0);
      await page.getByTestId('column-toggle-age').check();
      await expect(page.getByTestId('sort-age')).toBeVisible();
    } finally {
      await close();
    }
  });
});
