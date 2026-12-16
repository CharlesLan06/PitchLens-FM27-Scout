import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, launchApp, screenshot } from './helpers';

/**
 * REAL DATABASE: `backend/var/real.db` (the 42,347-player save). Closes the full
 * loop against real data: search -> pick 2 players -> compare -> change weights
 * -> save preset -> reload preset -> verify charts. The preset created here is
 * deleted again before the test finishes so the real database stays clean.
 */
test.describe('[real] Comparison page full loop @real', () => {
  test('search, compare, re-weight, save and reload a preset on the real save', async () => {
    const dbPath = path.join(REPO_ROOT, 'backend', 'var', 'real.db');
    test.skip(!fs.existsSync(dbPath), `real database not found: ${dbPath}`);
    const presetName = `E2E real 比较 ${Date.now()}`;

    const { page, close } = await launchApp({ dbPath });
    try {
      await page.getByTestId('nav-compare').click();
      await expect(page.getByTestId('comparison-page')).toBeVisible();

      await page.getByTestId('compare-search-input').fill('Haaland');
      await expect(page.getByTestId('compare-search-result-29179063')).toBeVisible({
        timeout: 60_000,
      });
      await page.getByTestId('compare-add-29179063').click();

      await page.getByTestId('compare-search-input').fill('Bellingham');
      await expect(page.getByTestId('compare-search-result-29232921')).toBeVisible({
        timeout: 60_000,
      });
      await page.getByTestId('compare-add-29232921').click();

      await expect(page.getByTestId('compare-attribute-matrix')).toBeVisible({ timeout: 60_000 });
      await expect(page.locator('[data-testid^="matrix-row-"]')).toHaveCount(52);
      await expect(page.getByTestId('compare-radar')).toBeVisible();
      await expect(page.getByTestId('compare-gap-matrix')).toBeVisible();
      await expect(page.getByTestId('compare-role-chart')).toBeVisible({ timeout: 60_000 });

      // Real data is complete: no honesty banner, and no cell is a missing value.
      await expect(page.getByTestId('compare-honesty')).toHaveCount(0);
      await expect(page.getByTestId('compare-detail-missing')).toHaveCount(0);
      await expect(page.getByTestId('matrix-cell-finishing-29179063')).not.toHaveText('—');

      // Adjust a weight group; the backend recomputes weighted scores.
      await expect(page.getByTestId('compare-weight-state')).toContainText('等权（默认）');
      await page.getByTestId('weight-group-technical').fill('2');
      await page.getByTestId('weight-group-technical').blur();
      await expect(page.getByTestId('compare-weight-state')).toContainText('自定义');
      await expect(page.getByTestId('compare-attribute-matrix')).toBeVisible();

      // Save the comparison preset.
      await page.getByTestId('preset-name').fill(presetName);
      await page.getByTestId('preset-save').click();
      const presetRow = page.locator('[data-testid^="preset-row-"]').filter({ hasText: presetName });
      await expect(presetRow).toBeVisible({ timeout: 30_000 });
      const presetId = ((await presetRow.getAttribute('data-testid')) ?? '').replace(
        'preset-row-',
        '',
      );
      expect(presetId).not.toBe('');

      // Reset the weights, then clear the selection and reload the saved preset.
      await page.getByTestId('compare-weight-reset').click();
      await expect(page.getByTestId('compare-weight-state')).toContainText('等权（默认）');
      await page.getByTestId('compare-remove-29179063').click();
      await page.getByTestId('compare-remove-29232921').click();
      await expect(page.getByText('选择至少两名球员开始比较')).toBeVisible();

      await page.getByTestId(`preset-load-${presetId}`).click();
      await expect(page.getByTestId('compare-card-29179063')).toBeVisible({ timeout: 60_000 });
      await expect(page.getByTestId('compare-card-29232921')).toBeVisible({ timeout: 60_000 });
      await expect(page.getByTestId('compare-weight-state')).toContainText('自定义');
      await expect(page.getByTestId('compare-radar')).toBeVisible({ timeout: 60_000 });
      await expect(page.getByTestId('compare-gap-matrix')).toBeVisible();
      await expect(page.locator('[data-testid^="matrix-row-"]')).toHaveCount(52);

      await screenshot(page, 'comparison-real');

      // Clean up: the real database must not keep test presets.
      await page.getByTestId(`preset-delete-${presetId}`).click();
      await page.getByTestId(`preset-delete-confirm-${presetId}`).click();
      await expect(presetRow).toHaveCount(0);
    } finally {
      await close();
    }
  });
});
