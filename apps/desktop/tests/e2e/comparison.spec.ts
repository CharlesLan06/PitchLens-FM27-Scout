import { expect, test } from '@playwright/test';
import { launchApp, screenshot } from './helpers';

/**
 * MOCK DATA: runs against `tests/.tmp/e2e-demo.db` (two synthetic imports:
 * 60 experimental players + 5 known-build players). Not a real save.
 *
 * `Demo Prospect` (900005) is seeded with a missing `finishing` attribute so the
 * comparison page can prove that missing data is skipped rather than drawn as 0.
 */
test.describe('[mock] Comparison page interactions', () => {
  test('adds, replaces and removes players with the 2-6 player guard', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-compare').click();
      await expect(page.getByTestId('comparison-page')).toBeVisible();
      await expect(page.getByText('选择至少两名球员开始比较')).toBeVisible();

      await page.getByTestId('compare-search-input').fill('Demo');
      await expect(page.getByTestId('compare-search-total')).toContainText('命中 5 名', {
        timeout: 30_000,
      });

      await page.getByTestId('compare-add-900001').click();
      await expect(page.getByTestId('compare-card-900001')).toBeVisible({ timeout: 30_000 });
      await page.getByTestId('compare-add-900002').click();
      await expect(page.getByTestId('compare-card-900002')).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId('compare-picker-count')).toContainText('2/6');

      // Replace the first player in place.
      await page.getByTestId('compare-replace-900001').click();
      await expect(page.getByTestId('compare-picker')).toContainText('正在替换「Demo Anchor」');
      await page.getByTestId('compare-add-900003').click();
      await expect(page.getByTestId('compare-card-900003')).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId('compare-card-900001')).toHaveCount(0);

      // Remove one player and confirm the min-2 hint returns.
      await page.getByTestId('compare-remove-900002').click();
      await expect(page.getByTestId('compare-card-900002')).toHaveCount(0);
      await expect(page.getByText('还需要一名球员')).toBeVisible();

      await screenshot(page, 'comparison-mock');
    } finally {
      await close();
    }
  });

  test('caps the selection at six players', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('active-import-select').selectOption('demo-experimental-import');
      await page.getByTestId('nav-compare').click();
      await expect(page.getByTestId('comparison-page')).toBeVisible();

      // Experimental import has 60 players; the default list is sorted by CA desc.
      for (let index = 0; index < 6; index += 1) {
        const addButton = page.locator('[data-testid^="compare-add-"]:not([disabled])').first();
        await addButton.click();
        await expect(page.getByTestId('compare-picker-count')).toContainText(`${index + 1}/6`);
      }

      await expect(page.getByTestId('compare-picker-count')).toContainText('6/6');
      await expect(page.getByTestId('compare-search-input')).toBeDisabled();
      await expect(page.getByTestId('compare-picker')).toContainText('已达 6 人上限');
      await expect(page.getByTestId('compare-selected-cards').locator(':scope > article')).toHaveCount(6);
    } finally {
      await close();
    }
  });
});
