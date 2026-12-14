import { expect, test } from '@playwright/test';
import { launchApp, screenshot } from './helpers';

/**
 * MOCK DATA: runs against `tests/.tmp/e2e-demo.db` like the other mock specs.
 * Covers the v1.1 theme settings: light / dark / system, persistence across
 * reload, no-flash boot and live OS theme following.
 */
test.describe('[mock] Theme settings and system following', () => {
  test('theme switches immediately and persists across reload', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-settings').click();
      await expect(page.getByTestId('settings-theme-light')).toBeVisible();

      await page.getByTestId('settings-theme-dark').click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      expect(await page.evaluate(() => localStorage.getItem('pitchlens.theme'))).toBe('dark');
      // Let the 150ms colour transitions settle before capturing artifacts.
      await page.waitForTimeout(250);
      await screenshot(page, 'theme-dark-settings');

      await page.getByTestId('nav-import').click();
      await screenshot(page, 'theme-dark-import');

      await page.getByTestId('nav-settings').click();
      await page.getByTestId('settings-theme-light').click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
      expect(await page.evaluate(() => localStorage.getItem('pitchlens.theme'))).toBe('light');
      await page.waitForTimeout(250);
      await screenshot(page, 'theme-light-settings');

      await page.getByTestId('nav-import').click();
      await screenshot(page, 'theme-light-import');

      // Reload: the inline boot script in index.html applies the persisted
      // theme before React mounts, so there is no flash of the wrong theme.
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
      expect(await page.evaluate(() => document.documentElement.style.colorScheme)).toBe('light');
      await page.getByTestId('app-shell').waitFor({ timeout: 30_000 });
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    } finally {
      await close();
    }
  });

  test('system mode follows OS color scheme live and shows current system theme', async () => {
    const { page, close } = await launchApp();
    try {
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.getByTestId('nav-settings').click();
      await page.getByTestId('settings-theme-system').click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await expect(page.getByTestId('settings-theme-system')).toContainText('当前系统主题：暗色');
      await page.waitForTimeout(250);
      await screenshot(page, 'theme-system-settings');

      await page.emulateMedia({ colorScheme: 'light' });
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
      await expect(page.getByTestId('settings-theme-system')).toContainText('当前系统主题：亮色');

      await page.emulateMedia({ colorScheme: 'dark' });
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

      // System mode is persisted; a reload keeps following the OS.
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    } finally {
      await close();
    }
  });
});
