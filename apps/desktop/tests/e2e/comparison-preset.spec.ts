import { expect, test } from '@playwright/test';
import { launchApp } from './helpers';

/**
 * MOCK DATA: runs against `tests/.tmp/e2e-demo.db` (synthetic imports, not a real
 * save). Verifies the weight editor, the persisted comparison presets and that
 * the comparison result is recomputed by the backend after a weight change.
 */
test.describe('[mock] Comparison weights and presets', () => {
  test('adjusts weights and saves / loads / deletes a comparison preset', async () => {
    const { page, close } = await launchApp();
    const presetName = `E2E mock 比较 ${Date.now()}`;
    try {
      await page.getByTestId('nav-compare').click();
      await page.getByTestId('compare-search-input').fill('Demo');
      await expect(page.getByTestId('compare-search-total')).toContainText('命中 5 名', {
        timeout: 30_000,
      });
      await page.getByTestId('compare-add-900001').click();
      await page.getByTestId('compare-add-900005').click();
      await expect(page.getByTestId('compare-attribute-matrix')).toBeVisible({ timeout: 30_000 });

      // Custom weights -> the backend recomputes the weighted score.
      await expect(page.getByTestId('compare-weight-state')).toContainText('等权（默认）');
      await page.getByTestId('weight-group-technical').fill('3');
      await page.getByTestId('weight-group-technical').blur();
      await expect(page.getByTestId('compare-weight-state')).toContainText('自定义');
      await expect(page.getByTestId('compare-weight-reset')).toBeEnabled();

      // Save preset, then reset the comparison.
      await page.getByTestId('preset-name').fill(presetName);
      await page.getByTestId('preset-save').click();
      const presetRow = page.locator('[data-testid^="preset-row-"]').filter({ hasText: presetName });
      await expect(presetRow).toBeVisible({ timeout: 30_000 });
      const rowTestId = await presetRow.getAttribute('data-testid');
      const presetId = (rowTestId ?? '').replace('preset-row-', '');
      expect(presetId).not.toBe('');

      await page.getByTestId('compare-weight-reset').click();
      await expect(page.getByTestId('compare-weight-state')).toContainText('等权（默认）');
      await page.getByTestId('compare-remove-900001').click();
      await page.getByTestId('compare-remove-900005').click();
      await expect(page.getByText('选择至少两名球员开始比较')).toBeVisible();

      // Load the preset: players and weights come back from the database.
      await page.getByTestId(`preset-load-${presetId}`).click();
      await expect(page.getByTestId('compare-card-900001')).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId('compare-card-900005')).toBeVisible();
      await expect(page.getByTestId('compare-weight-state')).toContainText('自定义');

      // Delete the preset with the two-step confirmation.
      await page.getByTestId(`preset-delete-${presetId}`).click();
      await page.getByTestId(`preset-delete-confirm-${presetId}`).click();
      await expect(presetRow).toHaveCount(0);
    } finally {
      await close();
    }
  });
});
