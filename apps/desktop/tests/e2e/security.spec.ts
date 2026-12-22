import { expect, test } from '@playwright/test';
import { launchApp } from './helpers';

/**
 * MOCK DATA: launches the real Electron app (with the seeded demo database) and
 * inspects the actual BrowserWindow preferences and renderer globals. This is a
 * security regression test, not a visual check.
 */
test.describe('[mock] Renderer isolation', () => {
  test('BrowserWindow uses the hardened webPreferences', async () => {
    const { app, close } = await launchApp();
    try {
      const prefs = await app.evaluate(({ BrowserWindow }) => {
        const window = BrowserWindow.getAllWindows()[0];
        return window?.webContents.getLastWebPreferences() ?? null;
      });
      expect(prefs).not.toBeNull();
      expect(prefs?.contextIsolation).toBe(true);
      expect(prefs?.nodeIntegration).toBe(false);
      expect(prefs?.nodeIntegrationInWorker).toBe(false);
      expect(prefs?.nodeIntegrationInSubFrames).toBe(false);
      expect(prefs?.sandbox).toBe(true);
      expect(prefs?.webviewTag).toBe(false);
      expect(prefs?.allowRunningInsecureContent).toBe(false);
      expect(prefs?.webSecurity).toBe(true);
    } finally {
      await close();
    }
  });

  test('renderer has only the whitelisted bridge and no Node.js primitives', async () => {
    const { page, close } = await launchApp();
    try {
      const result = await page.evaluate(async () => {
        const bridge = (window as unknown as { pitchlens?: Record<string, unknown> }).pitchlens;
        const globals = window as unknown as Record<string, unknown>;
        let nodeImport = 'unexpected';
        try {
          await import('node:fs');
          nodeImport = 'loaded';
        } catch {
          nodeImport = 'blocked';
        }
        return {
          hasBridge: Boolean(bridge),
          bridgeKeys: bridge ? Object.keys(bridge).sort() : [],
          hasRequire: typeof globals.require !== 'undefined',
          hasProcess: typeof globals.process !== 'undefined',
          hasModule: typeof globals.module !== 'undefined',
          hasIpcRenderer: bridge ? 'ipcRenderer' in bridge : true,
          hasCompare: Boolean(
            bridge &&
              typeof bridge.player === 'object' &&
              bridge.player !== null &&
              'compare' in (bridge.player as object),
          ),
          nodeImport,
        };
      });

      expect(result.hasBridge).toBe(true);
      expect(result.bridgeKeys).toEqual([
        'club',
        'comparisonPreset',
        'export',
        'player',
        'role',
        'save',
        'tactics',
      ]);
      expect(result.hasRequire).toBe(false);
      expect(result.hasProcess).toBe(false);
      expect(result.hasModule).toBe(false);
      expect(result.hasIpcRenderer).toBe(false);
      expect(result.hasCompare).toBe(true);
      expect(result.nodeImport).toBe('blocked');
    } finally {
      await close();
    }
  });
});
