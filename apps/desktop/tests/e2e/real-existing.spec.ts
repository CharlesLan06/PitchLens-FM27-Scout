import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, launchApp, screenshot } from './helpers';

/**
 * REAL DATABASE: the checked-out `backend/var/real.db` is a real save that was
 * imported before Task 3A and then enhanced with 251 per-nation name rows and
 * CA/PA promotion. Its quality counts are 288 verified / 48 unconfirmed / 1 N/A
 * (337 field_quality rows), which is the granularity users see in the app.
 */
test.describe('[real] Existing enhanced real database @real', () => {
  test('shows 288 verified / 48 unconfirmed and opens a verified profile', async () => {
    const dbPath = path.join(REPO_ROOT, 'backend', 'var', 'real.db');
    test.skip(!fs.existsSync(dbPath), `real database not found: ${dbPath}`);

    const { page, close } = await launchApp({ dbPath });
    try {
      await expect(page.getByTestId('quality-verified')).toContainText('288');
      await expect(page.getByTestId('quality-unconfirmed')).toContainText('48');
      await expect(page.getByTestId('quality-missing')).toContainText('0');
      await expect(page.getByTestId('quality-not_applicable')).toContainText('1');
      await expect(page.getByTestId('experimental-banner')).toBeVisible();

      await page.getByTestId('nav-database').click();
      await expect(page.getByText('42,347 人')).toBeVisible({ timeout: 60_000 });
      await page.locator('[data-testid^="player-row-"]').first().click();

      await expect(page.getByTestId('profile-name')).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('[data-testid^="attr-row-"]')).toHaveCount(52);
      await expect(page.getByTestId('ability-ca')).toHaveAttribute('data-status', 'verified');
      await expect(page.getByTestId('ability-pa')).toHaveAttribute('data-status', 'verified');

      await screenshot(page, 'real-existing-profile');
    } finally {
      await close();
    }
  });
});
