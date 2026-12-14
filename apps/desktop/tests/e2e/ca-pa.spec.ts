import { expect, test } from '@playwright/test';
import { launchApp } from './helpers';

/**
 * MOCK DATA: Demo Playmaker (uid 900003) is seeded at CA=200 / PA=200, the
 * maximum valid value. Demo Prospect (900005) has a missing finishing value and
 * the experimental import has unconfirmed CA/PA.
 */
test.describe('[mock] CA/PA 200 range', () => {
  test('accepts, filters and displays CA/PA at 200 and rejects 201', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-database').click();
      await expect(page.getByTestId('player-row-900003')).toBeVisible();

      await page.getByTestId('ca-min').fill('200');
      await page.getByTestId('ca-max').fill('200');
      await page.getByTestId('pa-min').fill('200');
      await page.getByTestId('pa-max').fill('200');
      await page.getByTestId('apply-filters').click();

      await expect(page.getByText('CA 范围应在 0–200 之间。')).toHaveCount(0);
      await expect(page.getByTestId('player-row-900003')).toBeVisible();
      await expect(page.getByTestId('player-row-900003')).toContainText('200');
      await expect(page.getByTestId('player-row-900001')).toHaveCount(0);
      await expect(page.locator('[data-testid^="player-row-"]')).toHaveCount(1);

      await page.getByTestId('player-row-900003').click();
      await expect(page.getByTestId('ability-ca')).toContainText('200');
      await expect(page.getByTestId('ability-pa')).toContainText('200');
      await expect(page.getByTestId('ability-ca')).toHaveAttribute('data-status', 'verified');
      await expect(page.getByTestId('ability-pa')).toHaveAttribute('data-status', 'verified');
      await page.getByTestId('profile-back').click();

      // Values above 200 are rejected with a friendly error and do not run a query.
      await page.getByTestId('ca-max').fill('201');
      await page.getByTestId('apply-filters').click();
      await expect(page.getByText('CA 范围应在 0–200 之间。')).toBeVisible();
      await page.getByTestId('ca-max').fill('200');
      await page.getByTestId('pa-min').fill('201');
      await page.getByTestId('apply-filters').click();
      await expect(page.getByText('PA 范围应在 0–200 之间。')).toBeVisible();
    } finally {
      await close();
    }
  });

  test('missing values never render 0 and unconfirmed markers remain visible', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-database').click();

      await page.getByTestId('player-row-900005').click();
      const finishing = page.getByTestId('attr-row-finishing');
      await expect(finishing).toHaveAttribute('data-status', 'missing');
      await expect(finishing).toContainText('—');
      await expect(finishing).not.toContainText('0');
      await page.getByTestId('profile-back').click();

      await page.getByTestId('active-import-select').selectOption('demo-experimental-import');
      await expect(page.locator('[data-testid^="player-row-"]').first()).toBeVisible();
      await page.getByTestId('player-search-input').fill('Aaron Anchor');
      await page.getByTestId('apply-filters').click();
      await page.getByTestId('player-row-800001').click();

      await expect(page.getByTestId('ability-ca')).toHaveAttribute('data-status', 'unconfirmed');
      await expect(page.getByTestId('ability-pa')).toHaveAttribute('data-status', 'unconfirmed');
      // Status dot + badge: shape/label cues, not colour alone.
      await expect(
        page.getByTestId('ability-ca').locator('[data-status="unconfirmed"]'),
      ).toHaveCount(2);
    } finally {
      await close();
    }
  });
});
