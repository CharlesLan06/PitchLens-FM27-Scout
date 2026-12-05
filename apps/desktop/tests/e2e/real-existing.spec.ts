import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, launchApp, screenshot } from './helpers';

/**
 * REAL DATABASE: the checked-out `backend/var/real.db` is a real save that was
 * imported before Task 3A and then enhanced with 251 per-nation name rows and
 * CA/PA promotion. The default UI shows the 86-row field-registry scope
 * (62/23/0/1); the 337-row entity x field scope is in the details panel.
 */
test.describe('[real] Existing enhanced real database @real', () => {
  test('shows registry and entity quality scopes and opens a verified profile', async () => {
    const dbPath = path.join(REPO_ROOT, 'backend', 'var', 'real.db');
    test.skip(!fs.existsSync(dbPath), `real database not found: ${dbPath}`);

    const { page, close } = await launchApp({ dbPath });
    try {
      await expect(page.getByTestId('quality-field-registry-total')).toContainText('86 行');
      await expect(page.getByTestId('quality-verified')).toContainText('62');
      await expect(page.getByTestId('quality-unconfirmed')).toContainText('23');
      await expect(page.getByTestId('quality-missing')).toContainText('0');
      await expect(page.getByTestId('quality-not_applicable')).toContainText('1');
      // The aggregate copy must be visible without opening a tooltip.
      await expect(page.getByTestId('nation-aggregate-note')).toContainText('229/229 适用国家有名字');
      await expect(page.getByTestId('nation-aggregate-note')).toContainText('不参与聚合判定');
      await page.getByTestId('quality-entity-details').locator('summary').click();
      await expect(page.getByTestId('quality-entity-verified')).toContainText('291');
      await expect(page.getByTestId('quality-entity-unconfirmed')).toContainText('23');
      await expect(page.getByTestId('quality-entity-total')).toContainText('337 行');
      await expect(page.getByTestId('experimental-banner')).toBeVisible();

      await page.getByTestId('nav-database').click();
      await expect(page.getByText('42,347 人')).toBeVisible({ timeout: 60_000 });
      const firstNation = page.locator('[data-testid="nation-cell"]').first();
      await expect(firstNation).not.toHaveText(/^\d+$/);
      await expect(firstNation).toHaveText('Norway');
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
