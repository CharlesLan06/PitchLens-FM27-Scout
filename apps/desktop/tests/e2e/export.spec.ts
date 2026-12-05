import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS, launchApp, queueSaveDialog } from './helpers';

/**
 * MOCK DATA: exports the seeded demo import through the real Electron main
 * process, the save dialog IPC and the Python sidecar. The generated CSV is
 * read back from disk; the XLSX is only checked for existence and size.
 */
test.describe('[mock] Player export', () => {
  test('exports the active filtered result through CSV and XLSX IPC', async () => {
    const { app, page, close } = await launchApp();
    const exportDir = path.join(ARTIFACTS, 'exports');
    fs.rmSync(exportDir, { recursive: true, force: true });
    fs.mkdirSync(exportDir, { recursive: true });
    const csvPath = path.join(exportDir, 'players.csv');
    const xlsxPath = path.join(exportDir, 'players.xlsx');

    try {
      await page.getByTestId('nav-database').click();
      await expect(page.getByText('5 人')).toBeVisible({ timeout: 30_000 });

      await queueSaveDialog(app, csvPath);
      await page.getByTestId('export-csv').click();
      await expect(page.getByText(/已导出 5 行/).last()).toBeVisible({ timeout: 30_000 });
      expect(fs.existsSync(csvPath)).toBe(true);
      const csv = fs.readFileSync(csvPath, 'utf8');
      expect(csv).toContain('Demo Anchor');
      expect(csv).toContain('Demo Prospect');

      await queueSaveDialog(app, xlsxPath);
      await page.getByTestId('export-xlsx').click();
      await expect
        .poll(() => fs.existsSync(xlsxPath), { timeout: 30_000, message: 'XLSX was not written' })
        .toBe(true);
      expect(fs.statSync(xlsxPath).size).toBeGreaterThan(1_000);
    } finally {
      await close();
    }
  });
});
