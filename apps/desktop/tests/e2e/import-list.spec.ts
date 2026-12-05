import { expect, test } from '@playwright/test';
import { launchApp, screenshot } from './helpers';

/**
 * MOCK DATA: these tests run against `tests/.tmp/e2e-demo.db`, created by
 * `scripts/seed_demo_db.py`. The database contains two synthetic imports
 * (60 experimental players + 5 known-build players). It is not a real save.
 */
test.describe('[mock] Save import list and import switching', () => {
  test('latest ready import is selected by default and the import list switches', async () => {
    const { page, close } = await launchApp();
    try {
      await expect(page.getByTestId('active-import-select')).toHaveValue('demo-known-import');
      await expect(page.locator('[data-testid^="import-row-"]')).toHaveCount(2);
      await expect(page.getByTestId('import-row-demo-known-import')).toContainText('demo-known.fm');

      await page.getByTestId('import-row-demo-experimental-import').click();
      await expect(page.getByTestId('active-import-select')).toHaveValue('demo-experimental-import');
      await expect(page.getByTestId('experimental-banner')).toBeVisible();
      await expect(page.getByTestId('experimental-banner')).toContainText('该 build 未经 fmsave 验证');
      await expect(page.getByTestId('experimental-banner')).toContainText('字段语义可能不准确');
      await expect(page.getByTestId('quality-verified')).toContainText('59');
      await expect(page.getByTestId('quality-unconfirmed')).toContainText('26');
      await expect(page.getByTestId('quality-missing')).toContainText('0');
      await expect(page.getByTestId('quality-not_applicable')).toContainText('1');
      await expect(page.getByTestId('quality-field-registry-total')).toContainText('86 行');
      await page.getByTestId('quality-entity-details').locator('summary').click();
      await expect(page.getByTestId('quality-entity-verified')).toContainText('71');
      await expect(page.getByTestId('quality-entity-total')).toContainText('101 行');
      await expect(page.getByTestId('quality-entity-details')).toContainText(
        '两种口径不可并排相加',
      );

      await page.getByTestId('dismiss-experimental-banner').click();
      await expect(page.getByTestId('experimental-banner')).toHaveCount(0);

      await page.getByTestId('active-import-select').selectOption('demo-known-import');
      await expect(page.getByTestId('experimental-banner')).toHaveCount(0);

      await page.getByTestId('active-import-select').selectOption('demo-experimental-import');
      await expect(page.getByTestId('experimental-banner')).toHaveCount(0);

      await screenshot(page, 'import-list');
    } finally {
      await close();
    }
  });

  test('switching imports clears the player database filter state', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-database').click();
      await expect(page.getByTestId('player-row-900001')).toBeVisible();

      await page.getByTestId('player-search-input').fill('Striker');
      await page.getByTestId('apply-filters').click();
      await expect(page.getByTestId('player-row-900002')).toBeVisible();
      await expect(page.getByTestId('player-row-900001')).toHaveCount(0);

      await page.getByTestId('active-import-select').selectOption('demo-experimental-import');
      await expect(page.getByTestId('player-search-input')).toHaveValue('');
      await expect(page.getByTestId('pager-label')).toContainText('第 1 / 2 页');
      await expect(page.getByTestId('player-table')).toBeVisible();
    } finally {
      await close();
    }
  });
});
