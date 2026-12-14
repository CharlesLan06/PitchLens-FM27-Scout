import { expect, test } from '@playwright/test';
import { launchApp } from './helpers';

/**
 * MOCK DATA: the known import has ages 18, 20, 22, 26 and 29.  The age filter
 * must not be clamped to the data range or to a fixed 0–120 default, and empty
 * values mean "unlimited".
 */
test.describe('[mock] Age filter has no fixed bounds', () => {
  test('accepts 1 and 70, treats empty as unlimited and rejects invalid input', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-database').click();
      await expect(page.getByTestId('player-row-900001')).toBeVisible();

      // Values below the data minimum (18) and above the data maximum (29) apply.
      await page.getByTestId('age-min').fill('1');
      await page.getByTestId('age-max').fill('70');
      await page.getByTestId('apply-filters').click();
      await expect(page.getByText('年龄必须是非负整数。')).toHaveCount(0);
      await expect(page.getByTestId('age-min')).toHaveValue('1');
      await expect(page.getByTestId('age-max')).toHaveValue('70');
      await expect(page.locator('[data-testid^="player-row-"]')).toHaveCount(5);

      // A minimum above every seeded player still runs and simply returns none.
      await page.getByTestId('age-min').fill('70');
      await page.getByTestId('age-max').fill('');
      await page.getByTestId('apply-filters').click();
      await expect(page.locator('[data-testid^="player-row-"]')).toHaveCount(0);

      // Clearing both bounds returns the full list.
      await page.getByTestId('age-min').fill('');
      await page.getByTestId('apply-filters').click();
      await expect(page.locator('[data-testid^="player-row-"]')).toHaveCount(5);

      // Negative and non-numeric input show a friendly error and keep the old rows.
      await page.getByTestId('age-min').fill('-1');
      await page.getByTestId('apply-filters').click();
      await expect(page.getByText('年龄必须是非负整数。')).toBeVisible();
      await expect(page.locator('[data-testid^="player-row-"]')).toHaveCount(5);

      await page.getByTestId('age-min').fill('abc');
      await page.getByTestId('apply-filters').click();
      await expect(page.getByText('年龄与能力范围必须是数字。')).toBeVisible();
      await expect(page.locator('[data-testid^="player-row-"]')).toHaveCount(5);

      // Valid wide bounds survive a profile round-trip.
      await page.getByTestId('age-min').fill('1');
      await page.getByTestId('age-max').fill('70');
      await page.getByTestId('apply-filters').click();
      await expect(page.locator('[data-testid^="player-row-"]')).toHaveCount(5);
      await page.getByTestId('player-row-900001').click();
      await expect(page.getByTestId('profile-back')).toBeVisible();
      await page.getByTestId('profile-back').click();
      await expect(page.getByTestId('age-min')).toHaveValue('1');
      await expect(page.getByTestId('age-max')).toHaveValue('70');
      await expect(page.locator('[data-testid^="player-row-"]')).toHaveCount(5);
    } finally {
      await close();
    }
  });
});
