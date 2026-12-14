import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { APP_ROOT, launchApp } from './helpers';

const packageJson = JSON.parse(
  fs.readFileSync(path.join(APP_ROOT, 'package.json'), 'utf8'),
) as { version: string };

test.describe('[mock] App version and debug labels', () => {
  test('sidebar shows the package.json version and main UI has no task/debug labels', async () => {
    const { page, close } = await launchApp();
    try {
      const expected = `v${packageJson.version}`;
      const version = page.getByTestId('app-version');
      await expect(version).toHaveText(expected);

      const sidebarText = await page.getByTestId('sidebar').innerText();
      expect(sidebarText).not.toContain('Task 3B');
      expect(sidebarText).not.toContain('Task 38');
      expect(sidebarText).not.toMatch(/Task\s+3[0-9A-Z]/i);
      expect(sidebarText).not.toContain('25 RPC');

      await page.getByTestId('nav-database').click();
      await expect(page.getByTestId('player-row-900001')).toBeVisible();
      const shellText = await page.getByTestId('app-shell').innerText();
      expect(shellText).not.toContain('Task 3B');
      expect(shellText).not.toContain('Task 38');
      expect(shellText).not.toMatch(/Task\s+3[0-9A-Z]/i);
      expect(shellText).not.toContain('25 RPC');

      // "About & technical details" shows the same single-source version.
      await page.getByTestId('nav-settings').click();
      await page.getByTestId('settings-group-about').click();
      await expect(page.getByTestId('about-product')).toContainText(`PitchLens ${expected}`);
    } finally {
      await close();
    }
  });
});
