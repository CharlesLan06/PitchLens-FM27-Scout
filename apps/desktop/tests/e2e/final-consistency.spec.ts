import { expect, test, type Locator, type Page } from '@playwright/test';
import { launchApp } from './helpers';

/**
 * Task 6 cross-cutting acceptance: ECharts must repaint from the shared CSS
 * design tokens when the theme changes. `echartsSetup.ts` resolves those
 * tokens for canvas; this test proves both theme instances reach the charts.
 */
async function ensureLight(page: Page): Promise<void> {
  await page.getByTestId('nav-settings').click();
  await page.getByTestId('settings-theme-light').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByTestId('nav-compare').click();
  await expect(page.getByTestId('comparison-page')).toBeVisible({ timeout: 60_000 });
}

async function addPlayer(page: Page, uid: number): Promise<void> {
  await page.getByTestId('compare-search-input').fill(String(uid));
  await expect(page.getByTestId(`compare-search-result-${uid}`)).toBeVisible({ timeout: 60_000 });
  await page.getByTestId(`compare-add-${uid}`).click();
  await expect(page.getByTestId(`compare-card-${uid}`)).toBeVisible({ timeout: 60_000 });
}

async function canvasSnapshot(locator: Locator): Promise<string> {
  const canvas = locator.locator('canvas').first();
  await expect(canvas).toBeVisible({ timeout: 60_000 });
  return canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL());
}

test.describe('[mock] Final v1.2 visual consistency', () => {
  test('radar and role charts repaint from shared tokens when theme changes', async () => {
    const { page, close } = await launchApp();
    try {
      await ensureLight(page);
      await addPlayer(page, 900001);
      await addPlayer(page, 900002);

      const radar = page.getByTestId('compare-radar');
      const role = page.getByTestId('compare-role-chart');
      await expect(page.getByTestId('compare-attribute-matrix')).toBeVisible({ timeout: 60_000 });
      await expect(role).toBeVisible({ timeout: 60_000 });
      await page.waitForTimeout(450);

      const radarLight = await canvasSnapshot(radar);
      const roleLight = await canvasSnapshot(role);
      expect(radarLight.length).toBeGreaterThan(2_000);
      expect(roleLight.length).toBeGreaterThan(2_000);

      await page.locator('button[title^="切换主题"]').click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await page.waitForTimeout(500);

      const radarDark = await canvasSnapshot(radar);
      const roleDark = await canvasSnapshot(role);
      expect(radarDark).not.toBe(radarLight);
      expect(roleDark).not.toBe(roleLight);
    } finally {
      await close();
    }
  });
});
