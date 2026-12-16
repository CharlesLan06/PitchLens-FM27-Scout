import { expect, test } from '@playwright/test';
import { launchApp } from './helpers';
import { radarTooltipLines } from '../../src/components/comparison/tooltips';

/**
 * Data honesty rules for the comparison page.
 *
 * The first test is a MOCK test (synthetic demo database) that uses the seeded
 * `Demo Prospect` player, whose `finishing` attribute is deliberately missing.
 * The remaining tests are pure formatting tests for the radar tooltip: they do
 * not launch Electron and do not need a database. The old heatmap's tooltip
 * test was removed together with its colour-block component; the replacement
 * gap matrix's unconfirmed/missing markers are covered by the E2E tests below
 * and in visual-states.spec.ts.
 */
test.describe('[mock] Comparison data honesty', () => {
  test('missing attributes are skipped, labelled and never drawn as zero', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-compare').click();
      await page.getByTestId('compare-search-input').fill('Demo');
      await expect(page.getByTestId('compare-search-total')).toContainText('命中 5 名', {
        timeout: 30_000,
      });
      await page.getByTestId('compare-add-900001').click();
      await page.getByTestId('compare-add-900005').click();
      await expect(page.getByTestId('compare-attribute-matrix')).toBeVisible({ timeout: 30_000 });

      // Demo Prospect misses `finishing`, which is a default radar dimension.
      await expect(page.getByTestId('compare-radar-skipped')).toContainText('射门');
      await expect(page.getByTestId('compare-radar-panel')).toContainText('并非 0 值');

      // The matrix renders a dash and the missing status, never 0.
      const missingCell = page.getByTestId('matrix-cell-finishing-900005');
      await expect(missingCell).toHaveAttribute('data-status', 'missing');
      await expect(missingCell).toHaveText('—');
      await expect(missingCell).not.toHaveText('0');
      await expect(page.getByTestId('matrix-cell-finishing-900001')).not.toHaveText('—');

      // The honesty banner names the player and the number of missing attributes.
      await expect(page.getByTestId('compare-honesty')).toContainText('属性缺失');
      await expect(page.getByTestId('compare-honesty')).toContainText('Demo Prospect');

      // Role scoring marks the partial score instead of pretending it is complete.
      await page.getByTestId('compare-role-select').selectOption('striker');
      const roleRow = page.getByTestId('role-score-row-900005');
      await expect(roleRow).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId('role-score-incomplete-900005')).toContainText('数据不完整');
      await expect(roleRow).toContainText('缺');
    } finally {
      await close();
    }
  });

  test('unconfirmed CA/PA surfaces the ability warning instead of a clean score', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('active-import-select').selectOption('demo-experimental-import');
      await page.getByTestId('nav-compare').click();
      await expect(page.getByTestId('comparison-page')).toBeVisible();
      await expect(page.getByTestId('compare-search-total')).toContainText('命中', {
        timeout: 30_000,
      });

      // Aaron Anchor and Bruno Bolt carry both verified attributes and an
      // explicit experimental (unconfirmed) CA/PA/position-profile context.
      await page.getByTestId('compare-search-input').fill('800001');
      await expect(page.getByTestId('compare-add-800001')).toBeVisible({ timeout: 30_000 });
      await page.getByTestId('compare-add-800001').click();
      await expect(page.getByTestId('compare-picker-count')).toContainText('1/6', {
        timeout: 30_000,
      });
      await page.getByTestId('compare-search-input').fill('800002');
      await expect(page.getByTestId('compare-add-800002')).toBeEnabled({ timeout: 30_000 });
      await page.getByTestId('compare-add-800002').click();
      await expect(page.getByTestId('compare-picker-count')).toContainText('2/6', {
        timeout: 30_000,
      });

      // The experimental import has no CA/PA validation, so the page must say so.
      await expect(page.getByTestId('compare-honesty')).toContainText('CA/PA 未全部 verified', {
        timeout: 30_000,
      });
      await expect(
        page.getByTestId('compare-card-ca-800001').locator('[aria-label="未确认"]'),
      ).toBeVisible();

      // The replacement gap matrix keeps unconfirmed attributes non-colour
      // coded: hollow dashed markers plus the literal 未确认 label.
      await expect(page.getByTestId('compare-gap-matrix')).toBeVisible({ timeout: 30_000 });
      const unconfirmedMarker = page.getByTestId('gap-marker-passing-800001');
      await expect(unconfirmedMarker).toHaveAttribute('data-status', 'unconfirmed');
      await expect(unconfirmedMarker.locator('svg')).toHaveAttribute(
        'data-marker-style',
        'hollow-dashed',
      );
      const unconfirmedValue = page.getByTestId('gap-value-passing-800001');
      await expect(unconfirmedValue).toHaveAttribute('data-status', 'unconfirmed');
      await expect(unconfirmedValue).toContainText('未确认');

      // Attribute-derived position scores inherit the unconfirmed context too.
      const positionScore = page
        .locator('[data-testid^="position-score-"][data-status="unconfirmed"]')
        .first();
      await expect(positionScore).toBeVisible();
      await expect(positionScore).toContainText('未确认');
    } finally {
      await close();
    }
  });
});

test.describe('Comparison tooltip formatting (pure)', () => {
  test('radar tooltip labels unconfirmed values and keeps missing values as a dash', () => {
    const text = radarTooltipLines({
      seriesName: 'Demo Prospect',
      values: [12, 9],
      attributes: ['finishing', 'passing'],
      statusOf: (attribute) => (attribute === 'passing' ? 'unconfirmed' : 'verified'),
    });
    expect(text).toBe('Demo Prospect<br/>射门：12<br/>传球：9（未确认）');
    expect(text).not.toContain('：0');

    const missingText = radarTooltipLines({
      seriesName: 'Demo Prospect',
      values: [null, 9],
      attributes: ['finishing', 'passing'],
      statusOf: () => 'missing',
    });
    expect(missingText).toContain('射门：—（缺失）');
    expect(missingText).not.toContain('射门：0');
  });
});
