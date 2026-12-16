import { expect, test, type Page } from '@playwright/test';
import { sanitizeErrorMessage } from '../../src/lib/errors';
import { DEMO_DB, launchApp } from './helpers';

/**
 * Task 3C visual-system regression tests (mock project, seeded demo database).
 *
 * These cover the comparison gap matrix that replaced the old colour-block
 * heatmap, its backend statistics and collapsible groups, honest missing-value
 * accounting, the query-aware empty state, and the error sanitizer that keeps
 * Python stack traces out of the renderer.
 */

async function openDemoApp() {
  const { app, page } = await launchApp({ dbPath: DEMO_DB });
  await expect(page.getByTestId('app-shell')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-testid="active-import-select"]')).toBeEnabled({
    timeout: 60_000,
  });
  return { app, page };
}

async function openComparison(page: Page) {
  await page.getByTestId('nav-compare').click();
  await expect(page.getByTestId('comparison-page')).toBeVisible();
}

async function addPlayer(page: Page, uid: number, name: string) {
  const search = page.getByTestId('compare-search-input');
  await search.fill(name);
  const add = page.getByTestId(`compare-add-${uid}`);
  await expect(add).toBeEnabled({ timeout: 30_000 });
  await add.click();
  await expect(page.getByTestId(`compare-card-${uid}`)).toBeVisible();
}

test.describe('[mock] Task 3C visual system', () => {
  test('attribute gap matrix replaces the heatmap with collapsible, backend-statistic rows', async () => {
    const { app, page } = await openDemoApp();
    try {
      await openComparison(page);
      await addPlayer(page, 900001, 'Demo Anchor');
      await addPlayer(page, 900002, 'Demo Striker');

      // The old colour-block panel is gone, not kept as a second presentation.
      await expect(page.getByTestId('compare-heatmap')).toHaveCount(0);
      await expect(page.getByTestId('compare-heatmap-panel')).toHaveCount(0);
      await expect(page.getByTestId('compare-gap-matrix')).toBeVisible({ timeout: 30_000 });
      expect(await page.locator('[data-gap-row]').count()).toBe(52);

      for (const group of ['technical', 'mental', 'physical', 'goalkeeping']) {
        await expect(page.getByTestId(`gap-group-toggle-${group}`)).toBeVisible();
        await expect(page.getByTestId(`gap-group-toggle-${group}`)).toHaveAttribute(
          'aria-expanded',
          'true',
        );
      }

      // Groups collapse and reopen without changing the underlying comparison.
      await page.getByTestId('gap-group-toggle-technical').click();
      await expect(page.getByTestId('gap-group-toggle-technical')).toHaveAttribute(
        'aria-expanded',
        'false',
      );
      await expect(page.getByTestId('gap-group-rows-technical')).toHaveCount(0);
      expect(await page.locator('[data-gap-row]').count()).toBe(37);
      await page.getByTestId('gap-group-toggle-technical').click();
      await expect(page.getByTestId('gap-group-rows-technical')).toBeVisible();
      expect(await page.locator('[data-gap-row]').count()).toBe(52);

      // Verified players use filled, per-player shapes and values directly on the axis.
      const marker = page.getByTestId('gap-marker-passing-900001');
      await expect(marker).toHaveAttribute('data-status', 'verified');
      await expect(marker).toHaveAttribute('data-value', /^[0-9]+$/);
      await expect(marker.locator('svg')).toHaveAttribute('data-marker-style', 'solid');
      await expect(page.getByTestId('gap-marker-passing-900002')).toBeVisible();

      // Keyboard focus exposes the full reading and backend-computed statistics.
      await page.getByTestId('gap-row-passing').focus();
      const inspect = page.getByTestId('gap-inspect');
      await expect(inspect).toContainText('当前检查 传球');
      await expect(inspect).toContainText('最小');
      await expect(inspect).toContainText('均值');
      await expect(inspect).toContainText('差距');
      await expect(inspect).toContainText('后端计算');
      const inspectedAnchor = page.getByTestId('gap-inspect-900001');
      await expect(inspectedAnchor).toHaveAttribute('data-status', 'verified');
      await expect(inspectedAnchor).not.toContainText('—');
    } finally {
      await app.close();
    }
  });

  test('gap matrix omits missing attributes from the axis and range statistics', async () => {
    const { app, page } = await openDemoApp();
    try {
      await openComparison(page);
      await addPlayer(page, 900005, 'Demo Prospect'); // missing finishing
      await addPlayer(page, 900002, 'Demo Striker');

      await expect(page.getByTestId('compare-gap-matrix')).toBeVisible({ timeout: 30_000 });

      // Missing never becomes a point at 0 and is never substituted into the range.
      await expect(page.getByTestId('gap-marker-finishing-900005')).toHaveCount(0);
      const missingValue = page.getByTestId('gap-value-finishing-900005');
      await expect(missingValue).toHaveAttribute('data-status', 'missing');
      await expect(missingValue.locator('span').first()).toHaveText('—');
      await expect(missingValue).toContainText('缺失');
      await expect(missingValue).not.toContainText('0');
      await expect(page.getByTestId('gap-marker-finishing-900002')).toHaveAttribute('data-status', 'verified');
      // Only one usable value remains, so there is no min–max connecting range.
      await expect(page.getByTestId('gap-range-finishing')).toHaveCount(0);

      await page.getByTestId('gap-row-finishing').focus();
      const inspect = page.getByTestId('gap-inspect');
      await expect(inspect).toContainText('Demo Prospect');
      await expect(inspect).toContainText('缺失');
      await expect(inspect).not.toContainText('Demo Prospect: 0');
      await expect(inspect).not.toContainText('Demo Prospect:0');
      await expect(inspect).toContainText('当前检查 射门');
      await expect(inspect).toContainText('最小 15');
      await expect(inspect).toContainText('最大 15');
      await expect(inspect).toContainText('差距 0');

      // The legend states the non-colour markers and the exclusion rule.
      const matrix = page.getByTestId('compare-gap-matrix');
      await expect(matrix).toContainText('虚线空心 = 未确认');
      await expect(matrix).toContainText('— 缺失或 N/A：不画在轴上');
      await expect(matrix).toContainText('不参与最小/最大/均值/差距/排名');
    } finally {
      await app.close();
    }
  });

  test('database empty state mentions the applied keyword', async () => {
    const { app, page } = await openDemoApp();
    try {
      await page.getByTestId('nav-database').click();
      const input = page.getByTestId('player-search-input');
      await input.fill('zzz-no-such-player');
      await page.getByTestId('apply-filters').click();

      const empty = page.getByTestId('database-empty');
      await expect(empty).toBeVisible({ timeout: 60_000 });
      await expect(empty).toContainText('zzz-no-such-player');
      await expect(empty).toContainText('筛选条件');
    } finally {
      await app.close();
    }
  });

  test('error sanitizer strips paths and stack traces', () => {
    const raw = [
      'Traceback (most recent call last):',
      '  File "C:\\work\\pitchlens\\backend\\pitchlens_backend\\cli.py", line 32, in main',
      '    upgrade_database()',
      '  File "C:\\work\\pitchlens\\backend\\.venv\\Lib\\site-packages\\sqlalchemy\\pool\\base.py", line 690, in __init__',
      '    self._connect()',
      'sqlalchemy.exc.DatabaseError: (sqlite3.DatabaseError) file is not a database',
    ].join('\n');

    const sanitized = sanitizeErrorMessage(raw);
    expect(sanitized.summary).not.toContain('Traceback');
    expect(sanitized.summary).not.toContain('C:\\');
    expect(sanitized.summary).not.toContain('sqlalchemy');
    expect(sanitized.summary.length).toBeLessThanOrEqual(220);
    expect(sanitized.technical).toContain('Traceback');

    const friendly = sanitizeErrorMessage('后端进程已退出（退出码 1）。');
    expect(friendly.summary).toBe('后端进程已退出（退出码 1）。');
  });
});
