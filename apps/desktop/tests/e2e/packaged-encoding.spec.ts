import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REAL_SAVE, queueOpenDialog } from './helpers';

/**
 * v1.0.0-rc2: installed-build regression for non-ASCII save paths.
 *
 * The rc1 installer failed on a save path containing CJK characters and spaces
 * with `unable to parse raw data as a unicode string`. This test imports the
 * original save in place (read-only) and a copy under a Chinese directory with
 * spaces, on the installed exe, with a System32-only PATH.
 *
 * The original save is supplied by the caller; it is never part of the repo.
 * Run with:
 *   PITCHLENS_PACKAGED_EXE="E:\pitchlens-test\PitchLens.exe" \
 *   PITCHLENS_ORIGINAL_SAVE="D:\示例 目录\示例存档.fm" pnpm test:e2e:packaged
 */
const EXE = process.env.PITCHLENS_PACKAGED_EXE ?? '';
const ORIGINAL_SAVE = process.env.PITCHLENS_ORIGINAL_SAVE ?? '';
const WORK = 'D:\\pitchlens-test\\e2e-encoding';
const USER_DATA = path.join(WORK, 'userdata');
const CHINESE_COPY = path.join(WORK, '中文 目录', '示例存档.fm');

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

function sha256(file: string): string {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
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

test.describe('[packaged] CJK and space paths @packaged', () => {
  test.skip(!EXE || !fs.existsSync(EXE), `PITCHLENS_PACKAGED_EXE not set or missing: ${EXE}`);
  test.skip(!ORIGINAL_SAVE || !fs.existsSync(ORIGINAL_SAVE), 'PITCHLENS_ORIGINAL_SAVE not set or missing');
  test.skip(!fs.existsSync(REAL_SAVE), `real save fixture not found: ${REAL_SAVE}`);

  test('original CJK path and Chinese-directory copy both import', async () => {
    fs.rmSync(WORK, { recursive: true, force: true });
    fs.mkdirSync(USER_DATA, { recursive: true });
    fs.mkdirSync(path.dirname(CHINESE_COPY), { recursive: true });
    fs.copyFileSync(REAL_SAVE, CHINESE_COPY);
    const hashBefore = sha256(ORIGINAL_SAVE);
    const originalSize = fs.statSync(ORIGINAL_SAVE).size;
    console.log(`[encoding] exe=${EXE}`);
    console.log(`[encoding] original=${path.basename(ORIGINAL_SAVE)} (${originalSize} B)`);
    console.log(`[encoding] copy=${path.basename(CHINESE_COPY)}`);

    const launched = await launchInstalled(USER_DATA);
    console.log(`[encoding] startup: ${launched.startupMs} ms`);
    try {
      const { app, page } = launched;

      // 1) The untouched original save, in place, path has CJK + spaces.
      await queueOpenDialog(app, ORIGINAL_SAVE);
      await page.getByTestId('import-save').click();
      await expect(page.getByTestId('import-progress')).toContainText('导入流程完成', {
        timeout: 600_000,
      });
      await expect(page.getByTestId('import-list')).toContainText('示例存档.fm');
      // This on-disk save is newer than the tmp_saves fixture, hence 42,585.
      await expect(page.getByTestId('import-list')).toContainText('42,585');
      await expect(page.getByTestId('quality-field-registry-total')).toContainText('86 行');
      await expect(page.getByTestId('quality-verified')).toContainText('62');

      // 2) A copy under a Chinese directory with a space.
      await queueOpenDialog(app, CHINESE_COPY);
      await page.getByTestId('import-save').click();
      await expect(page.locator('[data-testid^="import-row-"]')).toHaveCount(2, {
        timeout: 600_000,
      });
      await expect(page.getByTestId('import-progress')).toContainText('导入流程完成', {
        timeout: 600_000,
      });
      await expect(page.getByTestId('import-list')).toContainText('42,347');

      // No encoding error surfaced, and the protocol stream really is UTF-8.
      await expect(page.getByTestId('import-error')).toHaveCount(0);
      const stderr = fs.readFileSync(path.join(USER_DATA, 'logs', 'sidecar.stderr.log'), 'utf8');
      expect(stderr).toContain('stdio encodings stdin=utf-8/strict stdout=utf-8/strict');

      // Original save is read-only from the app's point of view.
      expect(fs.statSync(ORIGINAL_SAVE).size).toBe(originalSize);
      expect(sha256(ORIGINAL_SAVE)).toBe(hashBefore);

      expect(sidecarPids().length).toBeGreaterThan(0);
      await app.close();
      expect(await waitForNoSidecar()).toBe(true);
    } finally {
      await launched.app.close().catch(() => undefined);
    }
  });
});
