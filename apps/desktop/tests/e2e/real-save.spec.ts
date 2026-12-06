import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { REAL_SAVE, freshDbPath, launchApp, queueOpenDialog, screenshot } from './helpers';

/**
 * REAL SAVE: imports the checked-in FM27 save through the actual Electron UI,
 * the Python sidecar, the real parser and SQLite. No mocked RPC responses.
 * The test is skipped when the local save fixture is absent.
 */
test.describe('[real] Real save import @real', () => {
  test('imports the FM27 save, shows the summary, and opens a real profile', async () => {
    test.skip(!fs.existsSync(REAL_SAVE), `real save fixture not found: ${REAL_SAVE}`);

    const dbPath = freshDbPath('real-save');
    const { app, page, close } = await launchApp({ dbPath });
    try {
      await queueOpenDialog(app, REAL_SAVE);
      await page.getByTestId('import-save').click();

      await expect(page.getByTestId('import-progress')).toBeVisible({ timeout: 15_000 });
      await expect(page.getByTestId('import-progress')).toContainText(/计算文件哈希|解析球员|写入数据库/);
      await expect(page.getByTestId('import-progress')).toContainText('导入流程完成', {
        timeout: 480_000,
      });
      await expect(page.locator('[data-testid^="import-row-"]')).toHaveCount(1, {
        timeout: 30_000,
      });
      await expect(page.getByTestId('import-list')).toContainText(path.basename(REAL_SAVE));
      // The real import is known_build=false even though CA/PA were manually
      // promoted to verified for this exact build; the banner must still show.
      await expect(page.getByTestId('experimental-banner')).toBeVisible();
      await expect(page.getByTestId('experimental-banner')).toContainText('该 build 未经 fmsave 验证');
      await expect(page.getByText('27.1.1+2511875').first()).toBeVisible();
      await expect(page.getByText('42,347').first()).toBeVisible();
      // A fresh import also loads the bundled nation map, so it writes the
      // full 337 field-evidence rows (86 registry + 251 per-nation name rows).
      // The UI default is still the 86-row registry scope.
      await expect(page.getByTestId('quality-field-registry-total')).toContainText('86 行');
      await expect(page.getByTestId('quality-verified')).toContainText('62');
      await expect(page.getByTestId('quality-unconfirmed')).toContainText('23');
      await expect(page.getByTestId('quality-missing')).toContainText('0');
      await expect(page.getByTestId('quality-not_applicable')).toContainText('1');
      await page.getByTestId('quality-entity-details').locator('summary').click();
      await expect(page.getByTestId('quality-entity-verified')).toContainText('291');
      await expect(page.getByTestId('quality-entity-total')).toContainText('337 行');
      await page.getByTestId('dismiss-experimental-banner').click();

      await page.getByTestId('nav-database').click();
      await expect(page.getByText('42,347 人')).toBeVisible({ timeout: 60_000 });
      const firstRow = page.locator('[data-testid^="player-row-"]').first();
      await expect(firstRow.getByTestId('nation-cell')).toHaveText('Norway');
      await expect(firstRow.getByTestId('nation-cell')).not.toHaveText(/^\d+$/);
      await firstRow.click();

      await expect(page.getByTestId('profile-name')).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('[data-testid^="attr-row-"]')).toHaveCount(52);
      await expect(page.getByTestId('ability-ca')).toHaveAttribute('data-status', 'verified');
      await expect(page.getByTestId('ability-pa')).toHaveAttribute('data-status', 'verified');

      await screenshot(page, 'real-save-profile');
    } finally {
      await close();
    }
  });
});
