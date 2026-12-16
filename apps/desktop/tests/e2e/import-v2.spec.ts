import { expect, test } from '@playwright/test';
import { launchApp } from './helpers';

/**
 * MOCK DATA: the seeded `e2e-demo.db` contains a synthetic six-player known
 * build import and a synthetic 60-player experimental import.
 *
 * Task 4 acceptance: four-section import page, real registry quality data and
 * clickable field evidence. No assertion here invents a validation result.
 */
test.describe('[mock] Import page V2', () => {
  test('renders the four import sections with the main action first and real overview data', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-import').click();
      await expect(page.getByTestId('import-page')).toBeVisible();
      await expect(page.getByTestId('import-header')).toContainText('存档导入');
      await expect(page.getByTestId('import-save')).toBeVisible();
      await expect(page.getByTestId('refresh-imports')).toBeVisible();
      await expect(page.getByRole('navigation', { name: '面包屑' })).toContainText('导入存档');

      const stats = page.getByTestId('import-overview-stats');
      await expect(stats).toContainText('球员数');
      await expect(stats).toContainText('俱乐部数');
      await expect(stats).toContainText('国家数');
      await expect(stats).toContainText('导入耗时');
      await expect(stats).toContainText('5');
      await expect(stats).toContainText('8');
      await expect(stats).toContainText('13');

      const meta = page.getByTestId('import-overview-meta');
      await expect(meta).toContainText('27.1.1+2511875');
      await expect(meta).toContainText('demo-known.fm');
      await expect(meta).toContainText('SHA256');
      await expect(meta).toContainText('年龄分布');
      await expect(meta).toContainText('18–29 岁');
      await expect(meta).not.toContainText('NaN');

      // Sections are real siblings in reading order, not a decorative mock.
      const sectionTests = ['import-header', 'import-overview', 'quality-panel', 'import-list-panel'];
      for (const testId of sectionTests) {
        await expect(page.getByTestId(testId)).toBeVisible();
      }
      const sectionTestIds = await page
        .locator(
          '[data-testid="import-header"], [data-testid="import-overview"], [data-testid="quality-panel"], [data-testid="import-list-panel"]',
        )
        .evaluateAll((elements) =>
          elements.map((element) => element.getAttribute('data-testid')),
        );
      expect(sectionTestIds).toEqual(sectionTests);
    } finally {
      await close();
    }
  });

  test('quality cards open real registry field rows, paginate and close', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-import').click();
      await expect(page.getByTestId('quality-field-registry-total')).toContainText('86');
      await expect(page.getByTestId('quality-verified')).toContainText('61');
      await expect(page.getByTestId('quality-unconfirmed')).toContainText('24');
      await expect(page.getByTestId('quality-missing')).toContainText('0');
      await expect(page.getByTestId('quality-not_applicable')).toContainText('1');

      // The distribution bar is built from the same registry counts.
      await expect(page.getByTestId('quality-distribution')).toContainText('70.9%');
      await expect(page.getByTestId('quality-distribution')).toContainText('27.9%');
      await expect(page.getByTestId('quality-distribution')).toContainText('1.2%');
      await expect(page.getByTestId('quality-segment-verified')).toHaveAttribute('data-status', 'verified');
      await expect(page.getByTestId('quality-segment-unconfirmed')).toHaveAttribute(
        'data-status',
        'unconfirmed',
      );
      await expect(page.getByTestId('quality-segment-not_applicable')).toHaveAttribute(
        'data-status',
        'not_applicable',
      );

      const verifiedCard = page.getByTestId('quality-verified');
      await verifiedCard.click();
      await expect(verifiedCard).toHaveAttribute('aria-expanded', 'true');
      const details = page.getByTestId('quality-field-details');
      await expect(details).toBeVisible();
      await expect(details).toContainText('字段明细');
      await expect(details).toContainText('注册字段口径');
      await expect(page.getByTestId('quality-field-row')).toHaveCount(8);
      await expect(details).toContainText('第 1 / 8 页');
      await expect(details).toContainText('共 61 条');
      const firstPageFields = await page.getByTestId('quality-field-row').allTextContents();
      for (const row of await page.getByTestId('quality-field-row').all()) {
        await expect(row).toContainText('已验证');
      }

      await page.getByTestId('quality-details-next').click();
      await expect(details).toContainText('第 2 / 8 页');
      await expect(page.getByTestId('quality-field-row')).toHaveCount(8);
      await expect(details).not.toContainText('第 1 / 8 页');
      const secondPageFields = await page.getByTestId('quality-field-row').allTextContents();
      expect(secondPageFields).not.toEqual(firstPageFields);

      // Same card again closes the drawer.
      await verifiedCard.click();
      await expect(details).toHaveCount(0);
      await expect(verifiedCard).toHaveAttribute('aria-expanded', 'false');

      // Switching status loads that status's rows, never a stale cache.
      await page.getByTestId('quality-unconfirmed').click();
      await expect(details).toBeVisible();
      await expect(details).toContainText('第 1 / 3 页');
      await expect(details).toContainText('共 24 条');
      const unconfirmedRows = page.getByTestId('quality-field-row');
      await expect(unconfirmedRows).toHaveCount(8);
      for (const row of await unconfirmedRows.all()) {
        await expect(row).toContainText('未确认');
      }

      // A zero-count state opens an honest empty result, not fabricated rows.
      await page.getByTestId('quality-missing').click();
      await expect(details).toContainText('共 0 条');
      await expect(page.getByTestId('quality-details-empty')).toContainText('缺失');
      await expect(page.getByTestId('quality-field-row')).toHaveCount(0);

      await page.getByTestId('quality-details-close').click();
      await expect(details).toHaveCount(0);
      await expect(page.getByTestId('quality-missing')).toHaveAttribute('aria-expanded', 'false');
    } finally {
      await close();
    }
  });

  test('switching imports resets an open quality detail and updates the overview', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-import').click();
      await page.getByTestId('quality-verified').click();
      await expect(page.getByTestId('quality-field-details')).toBeVisible();
      await expect(page.getByTestId('quality-field-details')).toContainText('共 61 条');

      await page.getByTestId('active-import-select').selectOption('demo-experimental-import');
      await expect(page.getByTestId('quality-field-details')).toHaveCount(0);
      await expect(page.getByTestId('quality-verified')).toContainText('59');
      await expect(page.getByTestId('quality-verified')).toHaveAttribute('aria-expanded', 'false');
      await expect(page.getByTestId('import-overview-meta')).toContainText('27.2.0+2600000');
      await expect(page.getByTestId('import-overview-meta')).toContainText('实验性 build');
      await expect(page.getByTestId('import-overview-stats')).toContainText('60');

      await page.getByTestId('quality-verified').click();
      await expect(page.getByTestId('quality-field-details')).toContainText('共 59 条');
      await expect(page.getByTestId('quality-field-row')).toHaveCount(8);
      for (const row of await page.getByTestId('quality-field-row').all()) {
        await expect(row).toContainText('已验证');
      }
    } finally {
      await close();
    }
  });

  test('records expose selection, ordinary/experimental labels and the current-import state', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-import').click();
      const known = page.getByTestId('import-row-demo-known-import');
      const experimental = page.getByTestId('import-row-demo-experimental-import');
      await expect(known).toHaveAttribute('aria-pressed', 'true');
      await expect(known).toContainText('demo-known.fm');
      await expect(known).toContainText('27.1.1+2511875');
      await expect(known).toContainText('当前选中');
      await expect(known).toContainText('就绪');
      await expect(experimental).toHaveAttribute('aria-pressed', 'false');
      await expect(experimental).toContainText('实验性');

      await experimental.click();
      await expect(experimental).toHaveAttribute('aria-pressed', 'true');
      await expect(experimental).toContainText('当前选中');
      await expect(known).toHaveAttribute('aria-pressed', 'false');

      await page.getByTestId('refresh-imports').click();
      await expect(page.getByTestId('import-list-count')).toContainText('2 个导入');
      await expect(page.locator('[data-testid^="import-row-"]')).toHaveCount(2);
    } finally {
      await close();
    }
  });
});
