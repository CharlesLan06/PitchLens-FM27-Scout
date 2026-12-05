import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REAL_SAVE, queueOpenDialog, queueSaveDialog } from './helpers';

/**
 * TASK 4.3: end-to-end acceptance on the *installed* Windows build.
 *
 * The app is launched from its installed executable (not from the source tree)
 * with a sanitised environment: PATH contains only System32, so a bundled
 * Python/Node cannot be borrowed from the developer machine. A fresh
 * PITCHLENS_USER_DATA directory simulates first launch. The real FM27 save is
 * copied first; the original fixture is never touched.
 *
 * Run with:
 *   PITCHLENS_PACKAGED_EXE="C:\...\PitchLens.exe" pnpm test:e2e:packaged
 */
const EXE = process.env.PITCHLENS_PACKAGED_EXE ?? '';
const WORK = path.join(os.tmpdir(), 'pitchlens-packaged-e2e');
const USER_DATA = path.join(WORK, 'userdata');
const SAVE_COPY = path.join(WORK, 'save-copy.fm');
const EXPORT_CSV = path.join(WORK, 'players-export.csv');

interface Launched {
  app: ElectronApplication;
  page: Page;
  startupMs: number;
}

function cleanEnv(userData: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const key of [
    'SystemRoot',
    'WINDIR',
    'TEMP',
    'TMP',
    'USERPROFILE',
    'APPDATA',
    'LOCALAPPDATA',
    'ProgramData',
    'ComSpec',
    'NUMBER_OF_PROCESSORS',
    'OS',
    'PATHEXT',
    'PROCESSOR_ARCHITECTURE',
    'USERNAME',
  ]) {
    const value = process.env[key];
    if (value) env[key] = value;
  }
  // Clean-machine simulation: no Python, Node, pnpm or git on PATH.
  env.PATH = `${process.env.SystemRoot}\\System32;${process.env.SystemRoot}`;
  env.PITCHLENS_USER_DATA = userData;
  return env;
}

async function launchInstalled(userData: string): Promise<Launched> {
  const started = Date.now();
  const app = await electron.launch({
    executablePath: EXE,
    env: cleanEnv(userData),
    timeout: 120_000,
  });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.getByTestId('app-shell').waitFor({ timeout: 120_000 });
  return { app, page, startupMs: Date.now() - started };
}

function sidecarPids(): number[] {
  const out = execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      '(Get-Process pitchlens-backend -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id) -join ","',
    ],
    { encoding: 'utf8' },
  ).trim();
  return out ? out.split(',').map((value) => Number(value)) : [];
}

async function waitForNoSidecar(timeoutMs = 15_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (sidecarPids().length === 0) return true;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

test.describe('[packaged] Installed build acceptance @packaged', () => {
  test.skip(!EXE || !fs.existsSync(EXE), `PITCHLENS_PACKAGED_EXE not set or missing: ${EXE}`);
  test.skip(!fs.existsSync(REAL_SAVE), `real save fixture not found: ${REAL_SAVE}`);

  test('first launch → import → search → compare → preset → restart → export → cleanup', async () => {
    fs.rmSync(WORK, { recursive: true, force: true });
    fs.mkdirSync(USER_DATA, { recursive: true });
    fs.copyFileSync(REAL_SAVE, SAVE_COPY);
    console.log(`[packaged] exe=${EXE}`);
    console.log(`[packaged] userData=${USER_DATA}`);
    console.log(`[packaged] PATH=${cleanEnv(USER_DATA).PATH}`);

    const first = await launchInstalled(USER_DATA);
    console.log(`[packaged] first-window startup: ${first.startupMs} ms`);
    try {
      const { app, page } = first;

      // Fresh profile: import list empty, importer reachable.
      await expect(page.getByTestId('import-list-empty')).toBeVisible();
      await expect(page.getByTestId('import-list-empty')).toContainText('暂无导入记录');
      await expect(page.getByTestId('nav-import')).toBeVisible();

      // Import the real save copy through the real sidecar/parser.
      await queueOpenDialog(app, SAVE_COPY);
      await page.getByTestId('import-save').click();
      await expect(page.getByTestId('import-progress')).toBeVisible({ timeout: 15_000 });
      await expect(page.getByTestId('import-progress')).toContainText('导入流程完成', {
        timeout: 600_000,
      });
      await expect(page.locator('[data-testid^="import-row-"]')).toHaveCount(1, {
        timeout: 30_000,
      });
      // The importer stores the copied file name (the original fixture is copied
      // to a temp path before import), so the row shows that name.
      await expect(page.getByTestId('import-list')).toContainText('save-copy.fm');
      await expect(page.getByText('42,347').first()).toBeVisible();
      await expect(page.getByTestId('quality-field-registry-total')).toContainText('86 行');
      await expect(page.getByTestId('quality-verified')).toContainText('62');
      await expect(page.getByTestId('quality-unconfirmed')).toContainText('23');
      await expect(page.getByTestId('quality-missing')).toContainText('0');
      await expect(page.getByTestId('quality-not_applicable')).toContainText('1');
      await page.getByTestId('quality-entity-details').locator('summary').click();
      await expect(page.getByTestId('quality-entity-verified')).toContainText('291');
      await expect(page.getByTestId('quality-entity-total')).toContainText('337 行');
      await page.getByTestId('dismiss-experimental-banner').click();

      // Player database: 42,347 rows, English nation label.
      await page.getByTestId('nav-database').click();
      await expect(page.getByText('42,347 人')).toBeVisible({ timeout: 90_000 });
      const firstRow = page.locator('[data-testid^="player-row-"]').first();
      await expect(firstRow.getByTestId('nation-cell')).toHaveText('Norway');

      // Profile: 52 attributes, CA/PA verified for this build.
      await firstRow.click();
      await expect(page.getByTestId('profile-name')).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('[data-testid^="attr-row-"]')).toHaveCount(52);
      await expect(page.getByTestId('ability-ca')).toHaveAttribute('data-status', 'verified');
      await expect(page.getByTestId('ability-pa')).toHaveAttribute('data-status', 'verified');

      // Comparison: two players, radar + heatmap render, preset saved.
      await page.getByTestId('nav-compare').click();
      await page.getByTestId('compare-search-input').fill('a');
      const addButtons = page.locator('[data-testid^="compare-add-"]');
      await expect(addButtons.first()).toBeVisible({ timeout: 30_000 });
      await addButtons.nth(0).click();
      await addButtons.nth(1).click();
      await expect(page.getByTestId('compare-picker-count')).toContainText('2/6');
      await expect(page.getByTestId('compare-attribute-matrix')).toBeVisible({ timeout: 60_000 });
      await expect(page.getByTestId('compare-radar').locator('canvas').first()).toBeVisible({
        timeout: 60_000,
      });
      await expect(page.getByTestId('compare-heatmap').locator('canvas').first()).toBeVisible({
        timeout: 60_000,
      });
      await expect(page.getByTestId('compare-heatmap-legend')).toBeVisible();
      await expect(page.getByTestId('compare-heatmap-summary')).toContainText('偏高');
      const divergingBands = page
        .getByTestId('compare-heatmap-legend')
        .locator('[data-band^="high-"], [data-band^="low-"], [data-band="neutral"]');
      await expect(divergingBands).toHaveCount(11);

      await page.getByTestId('preset-name').fill('Task 4.3 packaged preset');
      await page.getByTestId('preset-save').click();
      await expect(page.locator('[data-testid^="preset-row-"]').first()).toBeVisible({
        timeout: 30_000,
      });

      // The installed app writes to <userData>/pitchlens.db.
      expect(fs.existsSync(path.join(USER_DATA, 'pitchlens.db'))).toBe(true);

      const pidsBeforeClose = sidecarPids();
      expect(pidsBeforeClose.length).toBeGreaterThan(0);
      await app.close();
      expect(await waitForNoSidecar()).toBe(true);
    } finally {
      if (first.app) {
        await first.app.close().catch(() => undefined);
      }
    }

    // Restart on the same profile: the import and the preset survive.
    const second = await launchInstalled(USER_DATA);
    console.log(`[packaged] restart startup: ${second.startupMs} ms`);
    try {
      const { app, page } = second;
      await expect(page.getByTestId('import-list')).toContainText('save-copy.fm', {
        timeout: 30_000,
      });

      await page.getByTestId('nav-compare').click();
      const loadButton = page.locator('[data-testid^="preset-load-"]').first();
      await expect(loadButton).toBeVisible({ timeout: 30_000 });
      await loadButton.click();
      await expect(
        page.locator(
          '[data-testid^="compare-card-"]:not([data-testid^="compare-card-name-"]):not([data-testid^="compare-card-ca-"]):not([data-testid^="compare-card-pa-"])',
        ),
      ).toHaveCount(2, {
        timeout: 30_000,
      });
      await expect(page.getByTestId('compare-picker-count')).toContainText('2/6');
      await expect(page.getByTestId('compare-attribute-matrix')).toBeVisible();

      // Export the full filtered player set to CSV.
      await page.getByTestId('nav-database').click();
      await expect(page.getByText('42,347 人')).toBeVisible({ timeout: 90_000 });
      await queueSaveDialog(app, EXPORT_CSV);
      await page.getByTestId('export-csv').click();
      await expect(page.getByText(/已导出 42,347 行/)).toBeVisible({ timeout: 300_000 });
      expect(fs.existsSync(EXPORT_CSV)).toBe(true);
      const csv = fs.readFileSync(EXPORT_CSV, 'utf8');
      const lines = csv.split(/\r?\n/).filter((line) => line.length > 0);
      expect(lines.length).toBe(42_348);
      expect(csv.split(/\r?\n/)[0]).toContain('player_uid,name');
      console.log(`[packaged] CSV export: ${lines.length - 1} rows, ${fs.statSync(EXPORT_CSV).size} bytes`);

      const pidsBeforeClose = sidecarPids();
      expect(pidsBeforeClose.length).toBeGreaterThan(0);
      await app.close();
      expect(await waitForNoSidecar()).toBe(true);
    } finally {
      if (second.app) {
        await second.app.close().catch(() => undefined);
      }
    }
  });
});
