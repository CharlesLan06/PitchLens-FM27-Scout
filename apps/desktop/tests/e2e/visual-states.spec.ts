import { expect, test, type Page } from '@playwright/test';
import { sanitizeErrorMessage } from '../../src/lib/errors';
import { DEMO_DB, launchApp } from './helpers';

/**
 * Task 3C visual-system regression tests (mock project, seeded demo database).
 *
 * These cover behaviour that used to be implicit in CSS: the diverging heatmap
 * bands and legend, the palette switch, the honest missing-value accounting, the
 * query-aware empty state, and the error sanitizer that keeps Python stack traces
 * out of the renderer.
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
  test('heatmap uses discrete diverging bands, a legend and a sequential alternative', async () => {
    const { app, page } = await openDemoApp();
    try {
      await openComparison(page);
      await addPlayer(page, 900001, 'Demo Anchor');
      await addPlayer(page, 900002, 'Demo Striker');

      const heatmap = page.getByTestId('compare-heatmap-panel');
      await expect(heatmap).toBeVisible({ timeout: 30_000 });

      // Diverging is the default: >= 5 discrete bands with stable data attributes.
      const legend = page.getByTestId('compare-heatmap-legend');
      await expect(legend).toBeVisible();
      await expect(legend).toHaveAttribute('data-palette', 'diverging');
      const divergingBands = legend.locator('[data-band]');
      expect(await divergingBands.count()).toBeGreaterThanOrEqual(5);
      await expect(legend.locator('[data-band="neutral"]')).toBeVisible();
      await expect(legend.locator('[data-band="low-1"]')).toBeVisible();
      await expect(legend.locator('[data-band="high-1"]')).toBeVisible();
      await expect(legend).toContainText('未确认');
      await expect(legend).toContainText('缺失');

      // A legend swatch carries the same colour as its band definition.
      const neutralColor = await legend.locator('[data-band="neutral"]').getAttribute('data-color');
      expect(neutralColor).toMatch(/^#[0-9a-f]{6}$/i);

      // Sequential palette is one click away and keeps the legend in sync.
      await page.getByTestId('compare-heatmap-palette-sequential').click();
      await expect(page.getByTestId('compare-heatmap-legend')).toHaveAttribute(
        'data-palette',
        'sequential',
      );
      const sequentialBands = page.getByTestId('compare-heatmap-legend').locator('[data-band]');
      expect(await sequentialBands.count()).toBeGreaterThanOrEqual(5);
      await expect(page.getByTestId('compare-heatmap-legend')).toContainText('17 ~ 20');

      await page.getByTestId('compare-heatmap-palette-diverging').click();
      await expect(page.getByTestId('compare-heatmap-legend')).toHaveAttribute(
        'data-palette',
        'diverging',
      );
    } finally {
      await app.close();
    }
  });

  test('heatmap summary accounts for missing cells instead of treating them as zero', async () => {
    const { app, page } = await openDemoApp();
    try {
      await openComparison(page);
      await addPlayer(page, 900005, 'Demo Prospect'); // missing finishing
      await addPlayer(page, 900002, 'Demo Striker');

      const summary = page.getByTestId('compare-heatmap-summary');
      await expect(summary).toBeVisible({ timeout: 30_000 });
      await expect(summary).toContainText('缺失');
      await expect(summary).toContainText('不绘制');
      await expect(summary).toContainText('绝不按 0');

      // The canvas legend still explains the two "not a value" cases.
      const legend = page.getByTestId('compare-heatmap-legend');
      await expect(legend).toContainText('基线缺失');
      await expect(legend).toContainText('缺失（不绘制）');
      await expect(legend).toContainText('未确认（虚框）');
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
      '  File "E:\\DSH PitchLens Project\\pitchlens\\backend\\pitchlens_backend\\cli.py", line 32, in main',
      '    upgrade_database()',
      '  File "E:\\DSH PitchLens Project\\pitchlens\\backend\\.venv\\Lib\\site-packages\\sqlalchemy\\pool\\base.py", line 690, in __init__',
      '    self._connect()',
      'sqlalchemy.exc.DatabaseError: (sqlite3.DatabaseError) file is not a database',
    ].join('\n');

    const sanitized = sanitizeErrorMessage(raw);
    expect(sanitized.summary).not.toContain('Traceback');
    expect(sanitized.summary).not.toContain('E:\\');
    expect(sanitized.summary).not.toContain('sqlalchemy');
    expect(sanitized.summary.length).toBeLessThanOrEqual(220);
    expect(sanitized.technical).toContain('Traceback');

    const friendly = sanitizeErrorMessage('后端进程已退出（退出码 1）。');
    expect(friendly.summary).toBe('后端进程已退出（退出码 1）。');
  });
});
