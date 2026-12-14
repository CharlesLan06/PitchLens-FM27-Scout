import { expect, test } from '@playwright/test';
import { launchApp } from './helpers';

/**
 * MOCK DATA: verifies bug 1 — the player-library view state (filter draft,
 * applied filters, results page, sort and column visibility) survives opening
 * a player profile and returning, sidebar navigation, and a renderer refresh.
 */
test.describe('[mock] Player library state persistence', () => {
  test('profile back, sidebar return and refresh restore query, filters, page, sort and columns', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-database').click();
      await page.getByTestId('active-import-select').selectOption('demo-experimental-import');
      await expect(page.locator('[data-testid^="player-row-"]').first()).toBeVisible();

      await page.getByTestId('page-size').selectOption('25');
      await expect(page.getByTestId('pager-label')).toContainText('第 1 / 3 页');

      // Apply broad age bounds so all 60 players remain and pagination stays 3 pages.
      await page.getByTestId('age-min').fill('10');
      await page.getByTestId('age-max').fill('40');
      await page.getByTestId('apply-filters').click();
      await expect(page.getByTestId('age-min')).toHaveValue('10');
      await expect(page.getByTestId('age-max')).toHaveValue('40');
      await expect(page.getByTestId('pager-label')).toContainText('第 1 / 3 页');

      // Sort by name ascending and hide a column.
      await page.getByTestId('sort-name').click();
      await expect(page.getByTestId('sort-name')).toContainText('▲');
      await page.locator('summary').filter({ hasText: '列' }).click();
      await page.getByTestId('column-toggle-age').uncheck();
      await expect(page.getByTestId('sort-age')).toHaveCount(0);
      await page.locator('summary').filter({ hasText: '列' }).click();

      // Move to page 2 and remember the first row there.
      await page.getByTestId('pager-next').click();
      await expect(page.getByTestId('pager-label')).toContainText('第 2 / 3 页');
      const firstRow = page.locator('[data-testid^="player-row-"]').first();
      const firstRowTestId = await firstRow.getAttribute('data-testid');
      const firstRowText = await firstRow.innerText();
      expect(firstRowTestId).toBeTruthy();

      const assertRestored = async () => {
        await expect(page.getByTestId('age-min')).toHaveValue('10');
        await expect(page.getByTestId('age-max')).toHaveValue('40');
        await expect(page.getByTestId('page-size')).toHaveValue('25');
        await expect(page.getByTestId('pager-label')).toContainText('第 2 / 3 页');
        await expect(page.getByTestId('sort-name')).toContainText('▲');
        await expect(page.getByTestId('sort-age')).toHaveCount(0);
        const restoredFirstRow = page.locator('[data-testid^="player-row-"]').first();
        await expect(restoredFirstRow).toHaveAttribute('data-testid', firstRowTestId!);
        await expect(restoredFirstRow).toContainText(firstRowText.trim().split('\n')[0] ?? '');
      };

      // 1) In-app back button from the profile.
      await firstRow.click();
      await expect(page.getByTestId('profile-back')).toBeVisible();
      await page.getByTestId('profile-back').click();
      await assertRestored();

      // 2) Sidebar navigation back from the profile.
      await page.locator('[data-testid^="player-row-"]').first().click();
      await expect(page.getByTestId('profile-back')).toBeVisible();
      await page.getByTestId('nav-database').click();
      await assertRestored();

      // 3) Renderer refresh (sessionStorage survives reload in the same window).
      await page.reload();
      await expect(page.getByTestId('app-shell')).toBeVisible();
      await page.getByTestId('nav-database').click();
      // The app re-selects the first ready import on relaunch; switch back to
      // the same import whose session state was persisted.
      await page.getByTestId('active-import-select').selectOption('demo-experimental-import');
      await assertRestored();
    } finally {
      await close();
    }
  });

  test('keyword, club, nation and position filters and results survive profile round-trip', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-database').click();
      await expect(page.getByTestId('player-row-900001')).toBeVisible();

      await page.getByTestId('player-search-input').fill('Striker');
      await page.getByTestId('club-filter').fill('Riverside');
      await page.getByTestId('nation-filter').fill('Spain');
      await page.getByTestId('age-min').fill('20');
      await page.getByTestId('age-max').fill('25');
      await page.getByTestId('position-STC').click();
      await page.getByTestId('apply-filters').click();
      await expect(page.getByTestId('player-row-900002')).toBeVisible();
      await expect(page.getByTestId('player-row-900001')).toHaveCount(0);

      await page.getByTestId('player-row-900002').click();
      await expect(page.getByTestId('profile-back')).toBeVisible();
      await page.getByTestId('profile-back').click();

      await expect(page.getByTestId('player-search-input')).toHaveValue('Striker');
      await expect(page.getByTestId('club-filter')).toHaveValue('Riverside');
      await expect(page.getByTestId('nation-filter')).toHaveValue('Spain');
      await expect(page.getByTestId('age-min')).toHaveValue('20');
      await expect(page.getByTestId('age-max')).toHaveValue('25');
      await expect(page.getByTestId('position-STC')).toHaveAttribute('data-active', 'true');
      await expect(page.getByTestId('player-row-900002')).toBeVisible();
      await expect(page.getByTestId('player-row-900001')).toHaveCount(0);
    } finally {
      await close();
    }
  });
});
